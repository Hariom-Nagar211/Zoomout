import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MAX_NAME_CHARS, ancestorsOf, boxFingerprints, buildFileView, buildView, deleteBox, loadMap, outdatedBoxes, saveBox,
} from '@zoomout/core';
import type { Box, CodeMap, Fingerprints, MapProblem, ViewNode, ZoomoutEvent } from '@zoomout/core';
import { decorateFile, decorateView, nodeFor } from './decorate.js';
import { FolderModel } from './folders.js';
import { MapModel } from './model.js';
import type { Snapshot } from './model.js';
import { promptText } from './prompt.js';
import { projectId } from './protocol.js';
import type { PanelState, TurnSummary, WebviewMessage } from './protocol.js';
import { BaselineStore, loadHighlights, saveHighlights } from './store.js';
import { TurnLog, withCurrentOwners } from './turns.js';
import type { Highlights, Owner, TurnFileChange } from './turns.js';

export interface Host {
  post(state: PanelState): void;
  openFile(path: string, line?: number): Promise<void>;
  /** `baseline` is the sha1 of the file's text before the turn (null for added files); the host reads it from the baseline store. */
  showChanges(title: string, items: Array<{ path: string; baseline: string | null; exists: boolean }>): Promise<void>;
  copyAndFocusAi(text: string): Promise<void>;
  pickFile(title: string, paths: string[]): Promise<void>;
  confirm(message: string): Promise<boolean>;
  /** Opens the install instructions in the browser. */
  openSetup(): void;
  copyMapCommand(): Promise<void>;
  showInfo(message: string): void;
  showError(message: string): void;
}

const baseName = (p: string): string => p.slice(p.lastIndexOf('/') + 1);
const sorted = (l: Iterable<string>): string[] => [...new Set(l)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
const exists = (snap: Snapshot, path: string): boolean => snap.index.files[path] !== undefined || snap.others.has(path);
/** Whether a highlighted file is one of those a "Project files" box stands for. */
const inProject = (owner: Owner | null, id: string): boolean => owner?.project === true && id === projectId(owner.chain[0]);
const NO_HIGHLIGHTS: Highlights = { v: 1, turns: [], outside: {} };
const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export class Controller {
  /** The saved map, or the folder map; `store` and `log` exist only with a saved one, so a folder map can't write. */
  private model: MapModel | FolderModel | null = null;
  private store: BaselineStore | null = null;
  private log: TurnLog | null = null;
  private status: PanelState['status'] = 'empty';
  /** Whether the panel was opened; a folder map is drawn only then. */
  private opened = false;
  private boxId: string | null = null;
  private filePath: string | null = null;
  private filter: number | 'all' = 'all';
  private queue: Promise<void> = Promise.resolve();

  /** `folderLimit`: the most code files a folder map is drawn for. */
  constructor(private readonly root: string, private readonly host: Host, private readonly folderLimit?: number) {}

  private run<T>(fn: () => Promise<T>): Promise<T> {
    const r = this.queue.then(fn);
    this.queue = r.then(() => undefined, () => undefined);
    return r;
  }

  start(): Promise<void> {
    return this.run(async () => {
      if ((await this.checkSaved()).usable) return this.begin();
      this.status = 'empty';
      this.post();
    });
  }
  /** The panel opened: without a saved map, draws one from the folders. */
  openPanel(): Promise<void> {
    return this.run(async () => {
      this.opened = true;
      if (await this.dropLostMap()) return;
      if (!this.model && this.status === 'empty') await this.drawFolders();
    });
  }
  onEvents(events: ZoomoutEvent[]): Promise<void> {
    return this.run(async () => {
      if (await this.dropLostMap()) return;
      if (!this.model || !this.log) return; // nothing is recorded before there is a saved map
      for (const e of events) this.log.onEvent(e, this.model.snapshot);
      if (!this.log.highlights.turns.some((t) => t.turn === this.filter)) this.filter = 'all';
      this.persist();
      this.post();
    });
  }
  onFiles(paths: string[], quiet: boolean): Promise<void> {
    return this.run(async () => {
      if (await this.dropLostMap()) return;
      if (this.model instanceof FolderModel) return this.updateFolders(this.model, paths);
      if (!this.model && this.status === 'unsupported' && await FolderModel.mayHoldCode(this.root, paths)) return this.drawFolders();
      if (!this.model || !this.log) return;
      const { before, after, changes } = await this.model.applyFileChanges(paths);
      if (changes.length === 0) return; // build output, logs, or a save that changed nothing
      this.log.onFileBatch(changes, before, after, quiet);
      this.fixNav(before.map);
      this.persist();
      this.post();
    });
  }
  onMapChanged(): Promise<void> {
    return this.run(async () => {
      if (await this.dropLostMap()) return;
      if (!(this.model instanceof MapModel)) return this.takeSavedMap();
      const old = this.model.snapshot.map;
      await this.model.reloadMap();
      this.fixNav(old);
      this.post();
    });
  }
  onBranchSwitch(): Promise<void> {
    return this.run(async () => {
      if (!(this.model instanceof MapModel)) return;
      this.clearHighlights();
      if (await this.dropLostMap()) return;
      const old = this.model.snapshot.map;
      await this.model.reloadMap();
      this.fixNav(old);
      this.post();
    });
  }
  rebuild(): Promise<void> {
    return this.run(async () => {
      if (await this.dropLostMap()) return;
      if (!(this.model instanceof MapModel)) {
        if (this.status === 'empty') return; // the panel was never opened
        if ((await this.checkSaved()).usable) return this.begin();
        return this.drawFolders();
      }
      const old = this.model.snapshot.map;
      this.status = 'loading';
      this.post();
      try {
        await this.model.rebuild();
        this.fixNav(old);
      } catch (e) {
        this.host.showError(`Zoomout could not rebuild the map: ${message(e)}`);
      } finally {
        this.status = 'ready';
        this.post();
      }
    });
  }
  handle(msg: WebviewMessage): Promise<void> {
    return this.run(async () => {
      await this.dropLostMap();
      await this.dispatch(msg);
    });
  }

  get state(): PanelState { return this.build(); }

  // ---- lifecycle ----

  private get appBoxExists(): boolean { return existsSync(join(this.root, '.codemap', 'boxes', 'app.json')); }

  /**
   * The saved map is gone: deleted, or not on this branch. Lets go of everything that records or saves,
   * then draws the folders instead. Returns whether it did.
   */
  private async dropLostMap(): Promise<boolean> {
    if (!(this.model instanceof MapModel) || this.appBoxExists) return false;
    this.model = null;
    this.store = null;
    this.log = null;
    this.filter = 'all';
    this.boxId = null;
    this.filePath = null;
    this.status = 'empty';
    if (this.opened) await this.drawFolders(); else this.post();
    return true;
  }

  /**
   * The AI saves a map one box at a time, so a saved map is usable from the moment its app box loads.
   * Problems are reported only for an app box that is there but broken; before that, the map is just not finished.
   */
  private async checkSaved(): Promise<{ usable: boolean; problems: MapProblem[] }> {
    const { map, problems } = await loadMap(this.root);
    const broken = !map.boxes.app && this.appBoxExists;
    return { usable: map.boxes.app !== undefined, problems: broken ? problems : [] };
  }

  /** Loads the saved map. A folder map stays on screen until it is there, and after a failure. */
  private async begin(): Promise<void> {
    if (!this.model) { this.status = 'loading'; this.post(); }
    try {
      const loaded = await MapModel.load(this.root);
      if (!loaded.snapshot.map.boxes.app) { // it broke while the code was being read
        if (!this.model) this.status = 'empty';
        if (!this.model && this.opened) return await this.drawFolders();
        return this.post();
      }
      this.model = loaded;
    } catch (e) {
      this.host.showError(`Zoomout could not read the code: ${message(e)}`);
      if (!this.model) this.status = 'failed';
      this.post();
      return;
    }
    this.filePath = null;
    const store = new BaselineStore(this.root);
    this.store = store;
    this.log = new TurnLog(loadHighlights(this.root), (c) => store.put(c));
    this.boxId = Object.values(this.model.snapshot.map.boxes).find((b) => b.parent === null)?.id ?? null;
    this.status = 'ready';
    this.post();
  }

  private async drawFolders(): Promise<void> {
    const old = this.model?.snapshot.map ?? { boxes: {} };
    this.status = 'loading';
    this.post();
    this.model = null;
    try {
      const drawn = await FolderModel.load(this.root, this.folderLimit);
      if (drawn instanceof FolderModel) {
        drawn.setProblems((await this.checkSaved()).problems);
        this.model = drawn;
        this.status = 'ready';
        this.fixNav(old);
      } else this.status = drawn === 'none' ? 'unsupported' : 'too-large';
    } catch (e) {
      this.host.showError(`Zoomout could not read the code: ${message(e)}`);
      this.status = 'failed';
    }
    this.post();
  }

  private async updateFolders(model: FolderModel, paths: string[]): Promise<void> {
    const old = model.snapshot.map;
    if (!(await model.applyFileChanges(paths))) return;
    if (model.hasCode) this.fixNav(old);
    else { this.model = null; this.status = 'unsupported'; }
    this.post();
  }

  private async takeSavedMap(): Promise<void> {
    const { usable, problems } = await this.checkSaved();
    if (usable) return this.begin();
    if (!(this.model instanceof FolderModel)) return;
    this.model.setProblems(problems);
    this.post();
  }

  private persist(): void {
    if (!this.log) return;
    try { saveHighlights(this.root, this.log.highlights); } catch (e) {
      this.host.showError(`Zoomout could not save highlights: ${message(e)}`);
    }
  }

  private clearHighlights(): void {
    if (this.model) this.log?.keep(this.model.snapshot);
    this.store?.clear();
    this.filter = 'all';
    this.persist();
  }

  /** Keeps what lights one box or file of the open view. Only with all turns shown, so nothing off screen is accepted. */
  private keepOne(id: string, snap: Snapshot): void {
    if (!this.log || this.filter !== 'all') return;
    const lit = new Set(this.filesLit(snap, id));
    this.log.keep(snap, (path) => lit.has(path));
    const { turns, outside } = this.log.highlights;
    if (turns.length === 0 && Object.keys(outside).length === 0) this.clearHighlights(); // drops the saved copies too
    else this.persist();
  }

  /** The highlights as drawn on the current map; `log.highlights` holds what was recorded at the time. */
  private highlights(snap: Snapshot): Highlights {
    return this.log ? withCurrentOwners(this.log.highlights, snap) : NO_HIGHLIGHTS;
  }

  /** The highlighted files that light a node of the open view. Show diff and Keep both go by this. */
  private filesLit(snap: Snapshot, id: string): string[] {
    const { boxId } = this;
    if (boxId === null) return [];
    const { turns, outside } = this.highlights(snap);
    const files: Array<[string, Owner | null]> = [...turns.flatMap((t) => t.files.map((f): [string, Owner | null] => [f.path, f.owner])), ...Object.entries(outside)];
    return files.filter(([path, owner]) => nodeFor({ boxId }, snap.map, owner, path) === id).map(([path]) => path);
  }

  private fixNav(oldMap: CodeMap): void {
    if (!this.model) return;
    const { map, index } = this.model.snapshot;
    if (this.boxId === null || !map.boxes[this.boxId]) {
      const chain = this.boxId !== null && oldMap.boxes[this.boxId] ? ancestorsOf(oldMap, this.boxId) : [];
      this.boxId = chain.find((id) => map.boxes[id] !== undefined)
        ?? Object.values(map.boxes).find((b) => b.parent === null)?.id ?? null;
    }
    if (this.filePath !== null && !index.files[this.filePath]) this.filePath = null;
  }

  // ---- state ----

  private build(): PanelState {
    const preview = this.model instanceof FolderModel;
    const empty: PanelState = {
      status: this.status, preview: false, problems: [], crumbs: [], view: null, deco: null, file: null, fileDeco: null,
      turns: [], selectedTurn: null, filesLeft: 0,
    };
    if (!this.model) return empty;
    const snap = this.model.snapshot;
    const h = this.highlights(snap);
    const turn = this.filter === 'all' ? null : this.filter;
    const crumbs: PanelState['crumbs'] = [];
    let view: PanelState['view'] = null;
    let deco: PanelState['deco'] = null;
    let file: PanelState['file'] = null;
    let fileDeco: PanelState['fileDeco'] = null;
    if (this.boxId !== null && snap.map.boxes[this.boxId]) {
      for (const id of [...ancestorsOf(snap.map, this.boxId)].reverse()) crumbs.push({ id, label: snap.map.boxes[id].name.value });
      if (this.filePath !== null) {
        crumbs.push({ id: this.filePath, label: baseName(this.filePath) });
        file = buildFileView(snap.index, this.filePath);
        fileDeco = decorateFile(this.filePath, h, turn);
      } else {
        view = buildView(snap.map, snap.index, snap.assignment, this.boxId);
        // Nobody chose these groups, so nobody is asked to regroup them.
        if (preview) view = { ...view, nodes: view.nodes.map((n) => ({ ...n, flags: [] })) };
        deco = decorateView(view, snap.map, h, {
          turn, outdated: preview ? [] : this.outdated(snap),
          isExtra: (p) => snap.others.has(p) || snap.index.files[p]?.isTest === true,
          isGone: (p) => !exists(snap, p) && !snap.hidden.has(p),
        });
      }
    }
    const turns: TurnSummary[] = h.turns.map((t) => ({
      turn: t.turn, prompt: t.prompt, message: t.message,
      boxesChanged: new Set(t.files.map((f) => f.owner?.chain[0]).filter((x): x is string => x !== undefined)).size,
      files: t.files.length,
    }));
    return {
      status: this.status, preview, problems: snap.problems, crumbs, view, deco, file, fileDeco,
      turns, selectedTurn: turn,
      filesLeft: new Set([...h.turns.flatMap((t) => t.files.map((f) => f.path)), ...Object.keys(h.outside)]).size,
    };
  }

  private outdated(snap: Snapshot): string[] {
    try {
      const before = JSON.parse(readFileSync(join(this.root, '.codemap', '.local', 'fingerprints.json'), 'utf8')) as Fingerprints;
      return outdatedBoxes(before, boxFingerprints(snap.map, snap.index, snap.assignment));
    } catch { return []; }
  }

  private post(): void { this.host.post(this.build()); }

  // ---- messages ----

  private async dispatch(msg: WebviewMessage): Promise<void> {
    if (msg.type === 'setup') return this.host.openSetup();
    if (msg.type === 'copyMapCommand') return this.host.copyMapCommand();
    if (!this.model) return this.post();
    const snap = this.model.snapshot;
    switch (msg.type) {
      case 'ready': return this.post();
      case 'open':
        if (snap.map.boxes[msg.id]) { this.boxId = msg.id; this.filePath = null; }
        else if (snap.index.files[msg.id]) this.filePath = msg.id;
        else if (snap.others.has(msg.id)) return this.host.openFile(msg.id); // nothing to list inside it
        else if (this.boxId !== null && msg.id === projectId(this.boxId)) return this.host.pickFile('Project files', this.projectFiles(snap, msg.id));
        else return;
        return this.post();
      case 'crumb':
        if (!snap.map.boxes[msg.id]) return;
        this.boxId = msg.id; this.filePath = null;
        return this.post();
      case 'rename': return this.rename(msg.id, msg.name);
      case 'remove': return this.remove(msg.id);
      case 'keep':
        if (msg.id === undefined) this.clearHighlights(); else this.keepOne(msg.id, snap);
        return this.post();
      case 'selectTurn':
        if (this.log) this.filter = msg.turn ?? 'all';
        return this.post();
      case 'openSymbol': return this.host.openFile(msg.path, msg.line);
      case 'openFile': return this.host.openFile(msg.path);
      case 'diff': return this.diff(msg.id, snap);
      case 'askAi': {
        const box = snap.map.boxes[msg.id];
        if (box) await this.host.copyAndFocusAi(promptText(box, this.filesOf(snap, msg.id)));
        return;
      }
      case 'tests': return this.tests(msg.id, snap);
    }
  }

  private async rename(id: string, raw: string): Promise<void> {
    if (!(this.model instanceof MapModel)) return;
    const box = this.model.snapshot.map.boxes[id];
    if (!box) return;
    const value = raw.trim();
    if (value === '' || value.length > MAX_NAME_CHARS || /[\r\n]/.test(value)) {
      this.host.showError(`A box name must be 1 to ${MAX_NAME_CHARS} characters on one line.`);
      return;
    }
    await saveBox(this.root, { ...box, name: { value, setBy: 'user' } });
    await this.model.reloadMap();
    this.post();
  }

  private async remove(id: string): Promise<void> {
    if (!(this.model instanceof MapModel)) return;
    const { map, index, assignment } = this.model.snapshot;
    const box = map.boxes[id];
    if (!box || box.parent === null || Object.values(map.boxes).some((b) => b.parent === id)) return;
    const node = buildView(map, index, assignment, box.parent).nodes.find((n) => n.id === id);
    if (!node?.flags.includes('empty-user-box')) return;
    if (!(await this.host.confirm(`Remove the empty box "${box.name.value}"?`))) return;
    await deleteBox(this.root, id);
    await this.model.reloadMap();
    this.fixNav(map);
    this.post();
  }

  /** Repo paths a node stands for: a box's whole subtree, an area's unsorted files, or one file. */
  private filesOf(snap: Snapshot, id: string): string[] {
    if (snap.map.boxes[id]) {
      const inside = (owner: string): boolean => ancestorsOf(snap.map, owner).includes(id);
      const out: string[] = [];
      for (const [p, o] of Object.entries(snap.assignment.byFile)) if (inside(o)) out.push(p);
      for (const [a, ps] of Object.entries(snap.assignment.unsorted)) if (inside(a)) out.push(...ps);
      return sorted(out);
    }
    if (id.startsWith('unsorted:')) return sorted(snap.assignment.unsorted[id.slice('unsorted:'.length)] ?? []);
    return [id];
  }

  /** The highlighted files a "Project files" box stands for, leaving out those that are gone. */
  private projectFiles(snap: Snapshot, id: string): string[] {
    if (!this.log) return [];
    const { turns, outside } = this.highlights(snap);
    const changed = turns.filter((t) => this.filter === 'all' || t.turn === this.filter)
      .flatMap((t) => t.files).filter((f) => inProject(f.owner, id)).map((f) => f.path);
    const byHand = Object.entries(outside).filter(([, owner]) => inProject(owner, id)).map(([p]) => p);
    return sorted([...changed, ...byHand]).filter((p) => exists(snap, p));
  }

  private labelOf(snap: Snapshot, id: string): string {
    const box = snap.map.boxes[id];
    if (box) return box.name.value;
    if (this.boxId !== null && id === projectId(this.boxId)) return 'Project files';
    const node: ViewNode | undefined = this.boxId !== null && snap.map.boxes[this.boxId]
      ? buildView(snap.map, snap.index, snap.assignment, this.boxId).nodes.find((n) => n.id === id) : undefined;
    return node?.label ?? baseName(id);
  }

  private async diff(id: string, snap: Snapshot): Promise<void> {
    if (!this.log) return;
    const records = this.log.highlights.turns
      .filter((t) => this.filter === 'all' || t.turn === this.filter)
      .sort((a, b) => a.turn - b.turn);
    const lit = new Set(this.filesLit(snap, id));
    const earliest = new Map<string, TurnFileChange>();
    const noDiff = new Set<string>();
    for (const t of records) {
      for (const f of t.files) {
        if (!lit.has(f.path)) continue;
        if (!earliest.has(f.path)) earliest.set(f.path, f);
        if (f.noDiff) noDiff.add(f.path);
      }
    }
    const items = sorted(earliest.keys()).filter((p) => !noDiff.has(p)).map((path) => {
      return { path, baseline: earliest.get(path)!.baseline, exists: exists(snap, path) };
    });
    if (items.length === 0 && noDiff.size > 0) {
      this.host.showInfo('Zoomout has no earlier copy to compare.');
      const [only] = noDiff;
      if (noDiff.size === 1 && exists(snap, only)) await this.host.openFile(only);
      return;
    }
    await this.host.showChanges(`Zoomout: ${this.labelOf(snap, id)}`, items);
  }

  private async tests(id: string, snap: Snapshot): Promise<void> {
    const targets = new Set(this.filesOf(snap, id));
    const found = new Set<string>();
    // The same rule buildView uses for "N tests": the index's isTest flag.
    for (const e of snap.index.edges) {
      if (e.kind === 'import' && targets.has(e.to) && snap.index.files[e.from]?.isTest === true) found.add(e.from);
    }
    await this.host.pickFile(`Tests for ${this.labelOf(snap, id)}`, sorted(found));
  }
}
