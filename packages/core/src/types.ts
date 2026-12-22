export type Lang = 'ts' | 'tsx' | 'js' | 'py';
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'ANY';
export type SetBy = 'user' | 'ai';

export interface CodeSymbol { name: string; kind: 'function' | 'class' | 'method'; startLine: number; endLine: number; hash: string; }
export interface RawImport { specifier: string; names: string[]; line: number; plain?: true; }   // names = local bound names ('*' for side-effect / re-export / require); Python `from` imports use 'imported:local' when the two differ
export interface RouteDef { method: HttpMethod; path: string; routerVar: string; handler: string; line: number; }
export interface RouterDecl { varName: string; prefix: string; prefixUnresolved?: true; app?: true; }                   // router = APIRouter(prefix="/items")
export interface RouterInclude { target: string; prefix: string; prefixUnresolved?: true; line: number; owner?: string; }   // app.include_router(items.router, prefix="/api")
export interface HttpCall { method: HttpMethod; path: string; line: number; }       // path already normalised, e.g. "/items/:param"

export interface ParsedFile {
  path: string; lang: Lang; isTest: boolean; parseError: boolean;
  symbols: CodeSymbol[]; imports: RawImport[];
  routes: RouteDef[]; routers: RouterDecl[]; includes: RouterInclude[]; httpCalls: HttpCall[];
  contentHash: string;   // sha1 of the whole file after CRLF->LF; lets the diff see edits that touch no symbol
}
export interface ResolvedImport { localName: string; path: string; }
export interface Edge { from: string; to: string; kind: 'import' | 'call'; exact: true; detail?: string; }  // detail e.g. "GET /items/{id}"
export interface StructureIndex { root: string; files: Record<string, ParsedFile>; edges: Edge[]; }

export interface Field<T> { value: T; setBy: SetBy; }
export interface Assignment { pattern: string; setBy: SetBy; }        // exact path or glob
export interface InferredEdge { to: string; label: string; setBy: SetBy; }
export interface Box {
  id: string; parent: string | null; kind: 'app' | 'area' | 'module';
  name: Field<string>; description: Field<string>;
  files: Assignment[]; inferredEdges: InferredEdge[];
}
export interface CodeMap { boxes: Record<string, Box>; }
export interface MapProblem { file: string; message: string; }

export interface FileAssignment { byFile: Record<string, string>; unsorted: Record<string, string[]>; }  // unsorted keyed by area id

export type ViewFlag = 'needs-regrouping' | 'empty-user-box';
export interface ViewNode { id: string; kind: 'box' | 'file' | 'unsorted' | 'project'; label: string; description: string; fileCount: number; testCount: number; flags: ViewFlag[]; }
export interface ViewEdge { from: string; to: string; kind: 'import' | 'call' | 'inferred'; exact: boolean; weight: number; }
export interface View { boxId: string; title: string; nodes: ViewNode[]; edges: ViewEdge[]; }
export interface FileView { path: string; symbols: CodeSymbol[]; more: number; }

export interface FileChange {
  path: string; status: 'added' | 'removed' | 'changed';
  symbolsAdded: CodeSymbol[]; symbolsRemoved: CodeSymbol[]; symbolsChanged: CodeSymbol[];
}
