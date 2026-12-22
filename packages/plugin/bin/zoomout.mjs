#!/usr/bin/env node
import { createRequire as __zoCreateRequire } from 'node:module';
import { fileURLToPath as __zoFileURLToPath } from 'node:url';
import { dirname as __zoDirname } from 'node:path';
const require = __zoCreateRequire(import.meta.url);
const __filename = __zoFileURLToPath(import.meta.url);
const __dirname = __zoDirname(__filename);
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});
var __commonJS = (cb, mod) => function __require2() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// ../../node_modules/ignore/index.js
var require_ignore = __commonJS({
  "../../node_modules/ignore/index.js"(exports2, module2) {
    function makeArray(subject) {
      return Array.isArray(subject) ? subject : [subject];
    }
    var UNDEFINED = void 0;
    var EMPTY = "";
    var SPACE = " ";
    var ESCAPE = "\\";
    var REGEX_LITERAL_SPECIAL = /[.*+?()[\]{}^$|\\/]/;
    var BOM = "\uFEFF";
    var REGEX_ANCHORED_GLOBSTAR = /^\/\*{2,}$/;
    var REGEX_REPLACE_LEADING_EXCAPED_EXCLAMATION = /^\\!/;
    var REGEX_REPLACE_LEADING_EXCAPED_HASH = /^\\#/;
    var REGEX_SPLITALL_CRLF = /\r?\n/g;
    var DOUBLE_SLASH = "//";
    var SLASH_CODE = 47;
    var DOT_CODE = 46;
    var SLASH = "/";
    var TMP_KEY_IGNORE = "node-ignore";
    if (typeof Symbol !== "undefined") {
      TMP_KEY_IGNORE = /* @__PURE__ */ Symbol.for("node-ignore");
    }
    var KEY_IGNORE = TMP_KEY_IGNORE;
    var define = (object, key, value) => {
      Object.defineProperty(object, key, { value });
      return value;
    };
    var RETURN_FALSE = () => false;
    var POSIX_CLASSES = {
      alnum: "0-9A-Za-z",
      alpha: "A-Za-z",
      blank: " \\t",
      cntrl: "\\x00-\\x1f\\x7f",
      digit: "0-9",
      graph: "!-.0-~",
      lower: "a-z",
      print: " -.0-~",
      punct: "!-.:-@\\[-`{-~",
      // git's `sane-ctype.h` classifies \v and \f as control, not space,
      //   unlike C's `isspace`
      space: " \\t\\n\\r",
      upper: "A-Z",
      xdigit: "0-9A-Fa-f"
    };
    var CLASS_MEMBERS_TO_ESCAPE = "\\]^-[";
    var escapeMember = (char) => CLASS_MEMBERS_TO_ESCAPE.indexOf(char) < 0 ? char : ESCAPE + char;
    var NON_SLASH = "(?!\\/)";
    var classSource = (negated, body2) => {
      if (negated) {
        return `[^\\/${body2}]`;
      }
      const source = `[${body2}]`;
      return new RegExp(source).test("/") ? NON_SLASH + source : source;
    };
    var scanBracket = (pattern, start2) => {
      const { length } = pattern;
      let index = start2 + 1;
      let negated = EMPTY;
      const lead = pattern[index];
      if (lead === "!" || lead === "^") {
        negated = "^";
        index++;
      }
      let body2 = EMPTY;
      let prev = EMPTY;
      for (; ; ) {
        const char = pattern[index];
        if (char === UNDEFINED) {
          return null;
        }
        if (char === ESCAPE) {
          const escaped = pattern[++index];
          body2 += escapeMember(escaped);
          prev = escaped;
        } else if (char === "-" && prev && index + 1 < length && pattern[index + 1] !== "]") {
          index++;
          let to = pattern[index];
          if (to === ESCAPE) {
            to = pattern[index += 1];
          }
          if (prev <= to) {
            body2 += `-${escapeMember(to)}`;
          }
          prev = EMPTY;
        } else if (char === "[" && pattern[index + 1] === ":") {
          const nameStart = index + 2;
          let end = nameStart;
          while (end < length && pattern[end] !== "]") {
            end++;
          }
          if (end === length) {
            return null;
          }
          if (end > nameStart && pattern[end - 1] === ":") {
            const name2 = pattern.slice(nameStart, end - 1);
            if (!Object.prototype.hasOwnProperty.call(POSIX_CLASSES, name2)) {
              return null;
            }
            body2 += POSIX_CLASSES[name2];
            prev = EMPTY;
            index = end;
          } else {
            body2 += escapeMember("[");
            prev = "[";
            index = nameStart - 2;
          }
        } else {
          body2 += escapeMember(char);
          prev = char;
        }
        index++;
        if (pattern[index] === "]") {
          return {
            end: index,
            source: classSource(negated, body2)
          };
        }
      }
    };
    var NEVER_MATCH = "[]";
    var PLACEHOLDER = "\0";
    var REGEX_RESTORE_PLACEHOLDER = new RegExp(
      `${PLACEHOLDER}(\\d+)${PLACEHOLDER}`,
      "g"
    );
    var TRAILING_WILDCARD = "\uE000";
    var TRAILING_DOUBLESTAR = "\uE001";
    var isReserved = (char) => char === PLACEHOLDER || char === TRAILING_WILDCARD || char === TRAILING_DOUBLESTAR;
    var extractBrackets = (pattern) => {
      const sources = [];
      const hold = (source) => `${PLACEHOLDER}${sources.push(source) - 1}${PLACEHOLDER}`;
      const { length } = pattern;
      let out2 = EMPTY;
      let index = 0;
      while (index < length) {
        const char = pattern[index];
        if (char === ESCAPE) {
          const escaped = pattern[index + 1];
          if (escaped === SLASH && index + 2 === length) {
            out2 += hold(NEVER_MATCH);
          } else if (escaped === "*" || escaped === "[" || escaped === SPACE) {
            out2 += pattern.slice(index, index + 2);
          } else {
            out2 += hold(
              REGEX_LITERAL_SPECIAL.test(escaped) ? ESCAPE + escaped : isReserved(escaped) ? `[${escaped}]` : escaped
            );
          }
          index += 2;
        } else if (isReserved(char)) {
          out2 += hold(`[${char}]`);
          index++;
        } else if (char === "[") {
          const scanned = scanBracket(pattern, index);
          if (scanned === null) {
            out2 += hold(NEVER_MATCH);
            index = length;
          } else {
            out2 += hold(scanned.source);
            index = scanned.end + 1;
          }
        } else {
          out2 += char;
          index++;
        }
      }
      return {
        source: out2,
        sources
      };
    };
    var DIRECT = null;
    var REGEX_INNER_SLASH = /\/(?!$)/;
    var WILDCARD = "[^\\/]*";
    var REPLACERS = [
      // Replace (\ ) with ' '
      // Only a space: an escaped tab or other whitespace is already a literal by
      //   the time it reaches here, and a bare tab must be left as one, not turned
      //   into a space.
      // (\ ) -> ' '
      // (\\ ) -> '\\ '
      // (\\\ ) -> '\\ '
      [
        // A run of backslashes is taken whole, from its first one, so no match
        //   ever starts again inside it -- `(\\+?) ` did, which made a long run
        //   quadratic.
        /(\\+)( ?)/g,
        (_, run3, space) => space ? run3.slice(0, run3.length - run3.length % 2) + SPACE : run3,
        ESCAPE + SPACE
      ],
      // git's wildmatch() reads a run of two or more asterisks as one globstar
      //   whenever the run fills a path segment: it starts the pattern or follows
      //   a `/`, and it ends the pattern or comes before a `/`. A run of two is
      //   already `**`; a longer one is folded into `**` here, so the steps
      //   below only ever have to know `**`.
      // `***/foo` -> `**/foo`, `a/***/b` -> `a/**/b`, `a/***` -> `a/**`
      // git also takes a run beside a literal prefix (`a***/b`) or beside an
      //   escaped slash (`***\/b`) as a globstar, and this does not; the README
      //   lists both, under "A run of asterisks".
      [
        /(^|\/)\*{3,}(?=\/|$)/g,
        (_, start2) => `${start2}**`,
        "*"
      ],
      // Escape metacharacters
      // which is written down by users but means special for regular expressions.
      // > There are 12 characters with special meanings:
      // > - the backslash \,
      // > - the caret ^,
      // > - the dollar sign $,
      // > - the period or dot .,
      // > - the vertical bar or pipe symbol |,
      // > - the question mark ?,
      // > - the asterisk or star *,
      // > - the plus sign +,
      // > - the opening parenthesis (,
      // > - the closing parenthesis ),
      // > - and the opening square bracket [,
      // > - the opening curly brace {,
      // > These special characters are often called "metacharacters".
      [
        /[\\$.|*+(){^]/g,
        (match) => `\\${match}`
      ],
      [
        // > a question mark (?) matches a single character
        /(?!\\)\?/g,
        () => "[^/]",
        "?"
      ],
      // leading slash
      [
        // > A leading slash matches the beginning of the pathname.
        // > For example, "/*.c" matches "cat-file.c" but not "mozilla-sha1/sha1.c".
        // A leading slash matches the beginning of the pathname
        /^\//,
        () => "^",
        SLASH
      ],
      // replace special metacharacter slash after the leading slash
      [
        /\//g,
        () => "\\/",
        SLASH
      ],
      [
        // > A leading "**" followed by a slash means match in all directories.
        // > For example, "**/foo" matches file or directory "foo" anywhere,
        // > the same as pattern "foo".
        // > "**/foo/bar" matches file or directory "bar" anywhere that is directly
        // >   under directory "foo".
        // Notice that the '*'s have been replaced as '\\*'
        /^\^*(?:\\\*\\\*\\\/)+/,
        // '**/foo' <-> 'foo'
        () => "(?:^|\\/)",
        "*"
      ],
      // starting
      [
        // there will be no leading '/'
        //   (which has been replaced by section "leading slash")
        // If starts with '**', adding a '^' to the regular expression also works
        DIRECT,
        (source, pattern) => {
          if (!source || source[0] === "^" || source[0] === "(") {
            return source;
          }
          const anchor = !REGEX_INNER_SLASH.test(pattern) ? "(?:^|\\/)" : "^";
          return anchor + source;
        }
      ],
      // two globstars
      [
        // Use lookahead assertions so that we could match more than one `'/**'`
        /\\\/\\\*\\\*(?=\\\/|$)/g,
        // Zero, one or several directories
        // should not use '*', or it will be replaced by the next replacer
        // Check if it is not the last `'/**'`
        (_, index, str) => index + 6 < str.length ? str.slice(index + 6) === "\\/" ? "(?:\\/[^\\/]+)+" : "(?:\\/[^\\/]+)*" : `\\/${TRAILING_DOUBLESTAR}`,
        "*"
      ],
      // normal intermediate wildcards
      [
        // Never replace escaped '*'
        // ignore rule '\*' will match the path '*'
        // 'abc.*/' -> go
        // 'abc.*'  -> skip this rule,
        //    coz trailing single wildcard will be handed by [trailing wildcard]
        /(^|[^\\])(?:\\\*)+(?!$)/g,
        // '*.js' matches '.js'
        // '*.js' doesn't match 'abc'
        // 1. An asterisk "*" matches anything except a slash.
        // 2. Other consecutive asterisks are considered regular asterisks
        //    and collapse into one non-slash wildcard run.
        (_, p1) => p1 + WILDCARD,
        "*"
      ],
      // trailing wildcard, held apart from a literal star
      [
        // The step above leaves a trailing `*` alone, so a single `\*` is all that
        //   can be left at the end here, and what stands in front of it says which
        //   kind it is. A wildcard arrives as the escaper wrote it, `\*` with
        //   nothing before it; a literal arrives as the user's own escape, which
        //   the escaper doubled, and then the star's own -- `\\` and then `\*`.
        //   There is no third case: every backslash still reaching the chain is
        //   one `\*`, `\[` or `\ ` carries itself, and each is followed by its
        //   own character, so a longer run can never form. This runs while the
        //   two are still distinct, before the unescape steps below collapse the
        //   literal onto the very `\*` a wildcard leaves behind.
        /(^|[^\\])((?:\\\\)*)\\\*$/,
        (match, p1, p2) => p2 === EMPTY ? p1 + TRAILING_WILDCARD : match,
        "*"
      ],
      [
        // unescape, revert step 3 except for back slash
        // For example, if a user escape a '\\*',
        // after step 3, the result will be '\\\\\\*'
        /\\\\\\(?=[$.|*+(){^])/g,
        () => ESCAPE,
        ESCAPE + ESCAPE
      ],
      [
        // '\\\\' -> '\\'
        /\\\\/g,
        () => ESCAPE,
        ESCAPE + ESCAPE
      ],
      [
        // Every real bracket expression -- POSIX classes included -- has already
        //   been held aside by `extractBrackets`, so the only `[` left in the
        //   pattern is an escaped, literal one.
        // A backslash could only stand at the end of the range if it quoted the
        //   `]`, and `\]` is held aside long before this.
        /\\\[([^\]/]*?)($|\])/g,
        // '\\[bar]' -> '\\\\[bar]'
        (match, range, close) => `\\[${range}${close}`,
        "["
      ],
      // ending
      [
        // 'js' will not match 'js.'
        // 'ab' will not match 'abc'
        DIRECT,
        // WTF!
        // https://git-scm.com/docs/gitignore
        // changes in [2.22.1](https://git-scm.com/docs/gitignore/2.22.1)
        // which re-fixes #24, #38
        // > If there is a separator at the end of the pattern then the pattern
        // > will only match directories, otherwise the pattern can match both
        // > files and directories.
        // 'js*' will not match 'a.js'
        // 'js/' will not match 'a.js'
        // 'js' will match 'a.js' and 'a.js/'
        (source) => {
          const last = source[source.length - 1];
          if (!last || last === TRAILING_WILDCARD || last === TRAILING_DOUBLESTAR) {
            return source;
          }
          return last === SLASH ? `${source}$` : `${source}(?=$|\\/$)`;
        }
      ]
    ];
    var REGEX_REPLACE_TRAILING_WILDCARD = /(^|\\\/)?\uE000$/;
    var MODE_IGNORE = "regex";
    var MODE_CHECK_IGNORE = "checkRegex";
    var UNDERSCORE = "_";
    var replaceTrailingWildcard = (_, p1) => {
      const prefix = p1 ? `${p1}[^/]+` : "[^/]*";
      return `${prefix}(?=$|\\/$)`;
    };
    var REGEX_REPLACE_TRAILING_DOUBLESTAR = /\uE001$/;
    var replaceTrailingDoublestar = () => "[\\s\\S]";
    var separatorAfter = (run3, at) => {
      let separator = EMPTY;
      for (let index = at + 1; index < run3.length && !run3[index].wildcard; index++) {
        separator += run3[index].single;
      }
      return separator;
    };
    var pinWildcards = (source) => {
      if (source.indexOf(WILDCARD) < 0) {
        return source;
      }
      const tokens = [];
      const { length } = source;
      let index = 0;
      while (index < length) {
        const char = source[index];
        if (source.startsWith(WILDCARD, index)) {
          tokens.push({ wildcard: true });
          index += WILDCARD.length;
        } else if (char === "[") {
          let end = index + 1;
          if (source[end] === "^") {
            end++;
          }
          if (source[end] === "]") {
            end++;
          }
          while (end < length && source[end] !== "]") {
            end += source[end] === ESCAPE ? 2 : 1;
          }
          end++;
          tokens.push({ single: source.slice(index, end) });
          index = end;
        } else if (char === ESCAPE) {
          tokens.push({ single: source.slice(index, index + 2) });
          index += 2;
        } else if (char === "(") {
          let depth = 0;
          let end = index;
          do {
            if (source[end] === ESCAPE) {
              end++;
            } else if (source[end] === "(") {
              depth++;
            } else if (source[end] === ")") {
              depth--;
            }
            end++;
          } while (end < length && depth > 0);
          if ("*+?".indexOf(source[end]) >= 0) {
            end++;
          }
          tokens.push({ boundary: source.slice(index, end) });
          index = end;
        } else if (char === "^" || char === "$") {
          tokens.push({ boundary: char });
          index++;
        } else {
          tokens.push({ single: char });
          index++;
        }
      }
      let out2 = EMPTY;
      let run3 = [];
      const flush = () => {
        let lastWildcard;
        run3.forEach((token, at) => {
          if (token.wildcard) {
            lastWildcard = at;
          }
        });
        run3.forEach((token, at) => {
          if (!token.wildcard) {
            out2 += token.single;
            return;
          }
          out2 += at === lastWildcard ? WILDCARD : `(?:(?!${separatorAfter(run3, at)})[^\\/])*`;
        });
        run3 = [];
      };
      tokens.forEach((token) => {
        if (token.boundary === void 0) {
          run3.push(token);
          return;
        }
        flush();
        out2 += token.boundary;
      });
      flush();
      return out2;
    };
    var makeRegexPrefix = (pattern) => {
      if (REGEX_ANCHORED_GLOBSTAR.test(pattern)) {
        pattern = "**";
      }
      const { source, sources } = extractBrackets(pattern);
      const replaced = REPLACERS.reduce(
        // A pass whose matcher finds nothing hands back the very string it was
        //   given, so asking first costs a search and saves a rewrite. Ten of the
        //   fifteen passes never fire for a typical .gitignore line, and between
        //   them they were 45% of this chain.
        (prev, [matcher, replacer, required]) => {
          if (matcher === DIRECT) {
            return replacer(prev, pattern);
          }
          if (required !== UNDEFINED && prev.indexOf(required) < 0) {
            return prev;
          }
          return matcher.test(prev) ? prev.replace(matcher, replacer.bind(pattern)) : prev;
        },
        source
      );
      return sources.length ? replaced.replace(
        REGEX_RESTORE_PLACEHOLDER,
        (match, index) => sources[index]
      ) : replaced;
    };
    var checkSourceOf = (body2, prefix) => {
      if (body2[body2.length - 1] === SLASH) {
        prefix = makeRegexPrefix(body2.slice(0, -1));
      }
      const head = prefix.slice(0, -1);
      const last = prefix[prefix.length - 1];
      return last === TRAILING_WILDCARD ? `${head}$` : last === TRAILING_DOUBLESTAR ? head : NEVER_MATCH;
    };
    var matchesBasename = (body2) => {
      const index = body2.indexOf(SLASH);
      return index < 0 || index === body2.length - 1;
    };
    var basenameOf = (path3) => {
      const end = path3.length - 1;
      const index = path3.lastIndexOf(
        SLASH,
        path3[end] === SLASH ? end - 1 : end
      );
      return index < 0 ? path3 : path3.slice(index + 1);
    };
    var parentOf2 = (path3) => {
      if (path3.charCodeAt(0) === SLASH_CODE || path3.indexOf(DOUBLE_SLASH) >= 0) {
        const slices = path3.split(SLASH).filter(Boolean);
        slices.pop();
        return slices.length ? slices.join(SLASH) + SLASH : EMPTY;
      }
      const end = path3.length - 1;
      const cut = path3.lastIndexOf(
        SLASH,
        path3.charCodeAt(end) === SLASH_CODE ? end - 1 : end
      );
      return cut < 0 ? EMPTY : path3.slice(0, cut + 1);
    };
    var isString = (subject) => typeof subject === "string";
    var checkPattern = (pattern) => pattern && isString(pattern);
    var splitPattern = (pattern) => (pattern[pattern.length - 1] === "\r" ? pattern.slice(0, -1) : pattern).split(REGEX_SPLITALL_CRLF).filter(Boolean);
    var IgnoreRule = class {
      constructor(pattern, mark, body2, ignoreCase, negative, prefix) {
        this.pattern = pattern;
        this.mark = mark;
        this.negative = negative;
        define(this, "body", body2);
        define(this, "ignoreCase", ignoreCase);
        define(this, "regexPrefix", prefix);
      }
      // Worked out on first use and kept behind an own property, the way `regex`
      //   caches itself in `_regex`. Deciding it in the constructor instead would
      //   add a fourth `defineProperty` to every rule ever built, which cost 4% of
      //   every compile -- including the compiles of rules that are never matched
      //   against anything.
      get _basenameOnly() {
        return define(this, "_basenameOnly", matchesBasename(this.body));
      }
      get regex() {
        const key = UNDERSCORE + MODE_IGNORE;
        if (this[key]) {
          return this[key];
        }
        return this._make(MODE_IGNORE, key);
      }
      get checkRegex() {
        const key = UNDERSCORE + MODE_CHECK_IGNORE;
        if (this[key]) {
          return this[key];
        }
        return this._make(MODE_CHECK_IGNORE, key);
      }
      _make(mode, key) {
        const str = pinWildcards(
          mode === MODE_IGNORE ? this.regexPrefix.replace(REGEX_REPLACE_TRAILING_WILDCARD, replaceTrailingWildcard).replace(REGEX_REPLACE_TRAILING_DOUBLESTAR, replaceTrailingDoublestar) : checkSourceOf(this.body, this.regexPrefix)
        );
        const regex = this.ignoreCase ? new RegExp(str, "i") : new RegExp(str);
        return define(this, key, regex);
      }
    };
    var hasTrailingBackslash = (str) => {
      let count = 0;
      while (str[str.length - count - 1] === ESCAPE) {
        count++;
      }
      return count % 2 === 1;
    };
    var trimEnd = (body2, stripLineEnd) => {
      let lineEnd = body2.length;
      let end;
      for (; ; ) {
        if (stripLineEnd && body2[lineEnd - 1] === "\r") {
          lineEnd--;
        }
        end = lineEnd;
        while (body2[end - 1] === SPACE) {
          end--;
        }
        if (!stripLineEnd || body2[end - 1] !== "\n") {
          break;
        }
        lineEnd = end - 1;
      }
      if (end === lineEnd) {
        return body2.slice(0, lineEnd);
      }
      let backslashes = 0;
      while (body2[end - backslashes - 1] === ESCAPE) {
        backslashes++;
      }
      return backslashes % 2 ? body2.slice(0, end - 1) + SPACE : body2.slice(0, end);
    };
    var createRule = (pattern, mark, ignoreCase, stripLineEnd, stripBOM) => {
      let body2 = stripBOM && pattern[0] === BOM ? pattern.slice(1) : pattern;
      if (body2[0] === "#") {
        return;
      }
      let negative = false;
      if (body2[0] === "!") {
        negative = true;
        body2 = body2.slice(1);
      }
      const last = body2[body2.length - 1];
      if (last === SPACE || stripLineEnd && (last === "\r" || last === "\n")) {
        body2 = trimEnd(body2, stripLineEnd);
      }
      if (!body2 || hasTrailingBackslash(body2)) {
        return;
      }
      body2 = body2.replace(REGEX_REPLACE_LEADING_EXCAPED_EXCLAMATION, "!").replace(REGEX_REPLACE_LEADING_EXCAPED_HASH, "#");
      const regexPrefix = makeRegexPrefix(body2);
      return new IgnoreRule(
        pattern,
        mark,
        body2,
        ignoreCase,
        negative,
        regexPrefix
      );
    };
    var RuleManager = class {
      constructor(ignoreCase) {
        this._ignoreCase = ignoreCase;
        this._rules = [];
        this._basenameCount = 0;
      }
      _add(pattern, index) {
        if (pattern && pattern[KEY_IGNORE]) {
          this._rules = this._rules.concat(pattern._rules._rules);
          this._basenameCount += pattern._rules._basenameCount;
          this._added = true;
          return;
        }
        const isStr = isString(pattern);
        const raw = isStr ? pattern : pattern.pattern;
        const rule = checkPattern(raw) && createRule(
          raw,
          isStr ? UNDEFINED : pattern.mark,
          this._ignoreCase,
          !this._split,
          this._stripBOM && !index
        );
        if (rule) {
          this._added = true;
          this._rules.push(rule);
          if (matchesBasename(rule.body)) {
            this._basenameCount++;
          }
        }
      }
      // @param {Array<string> | string | Ignore} pattern
      add(pattern) {
        this._added = false;
        this._split = isString(pattern);
        this._stripBOM = !this._split || pattern[0] === BOM;
        makeArray(
          this._split ? splitPattern(pattern) : pattern
        ).forEach(this._add, this);
        if (this._added) {
          this._literalRules = UNDEFINED;
        }
        return this._added;
      }
      // Match the literal 'abc/' for `checkIgnore`, last rule wins. Only a rule
      //   ending in a wildcard can match it (see `checkSourceOf`), so the rest
      //   are left out once, rather than tested or compiled for every path.
      testLiteral(path3) {
        const rules = this._literalRules || (this._literalRules = this._rules.filter(
          ({ body: body2 }) => body2[body2.length - (body2[body2.length - 1] === SLASH ? 2 : 1)] === "*"
        ));
        let ignored = false;
        let unignored = false;
        let matchedRule;
        for (let index = rules.length - 1; index >= 0; index--) {
          const rule = rules[index];
          if (rule.checkRegex.test(path3)) {
            ignored = !rule.negative;
            unignored = rule.negative;
            matchedRule = rule.negative ? UNDEFINED : rule;
            break;
          }
        }
        const ret = {
          ignored,
          unignored
        };
        if (matchedRule) {
          ret.rule = matchedRule;
        }
        return ret;
      }
      // Test one single path without recursively checking parent directories
      //
      // - mode `string` either `MODE_IGNORE` or `MODE_CHECK_IGNORE`
      // @returns {TestResult}
      test(path3, mode) {
        const rules = this._rules;
        const { length } = rules;
        const shortcut = this._basenameCount * 2 >= length;
        const basename2 = shortcut ? basenameOf(path3) : path3;
        for (let index = length - 1; index >= 0; index--) {
          const rule = rules[index];
          if (rule[mode].test(
            shortcut && rule._basenameOnly ? basename2 : path3
          )) {
            const { negative } = rule;
            const ret = {
              ignored: !negative,
              unignored: negative
            };
            if (!negative) {
              ret.rule = rule;
            }
            return ret;
          }
        }
        return {
          ignored: false,
          unignored: false
        };
      }
    };
    var throwError = (message, Ctor) => {
      throw new Ctor(message);
    };
    var checkPath = (path3, originalPath, doThrow) => {
      if (!isString(path3)) {
        return doThrow(
          `path must be a string, but got \`${originalPath}\``,
          TypeError
        );
      }
      if (!path3) {
        return doThrow(`path must not be empty`, TypeError);
      }
      if (checkPath.isNotRelative(path3)) {
        const r2 = "`path.relative()`d";
        return doThrow(
          `path should be a ${r2} string, but got "${originalPath}"`,
          RangeError
        );
      }
      return true;
    };
    var isNotRelative = (path3) => {
      const first = path3.charCodeAt(0);
      if (first === SLASH_CODE) {
        return true;
      }
      if (first !== DOT_CODE) {
        return false;
      }
      if (path3.length === 1) {
        return true;
      }
      const second = path3.charCodeAt(1);
      if (second === SLASH_CODE) {
        return true;
      }
      if (second !== DOT_CODE) {
        return false;
      }
      return path3.length === 2 || path3.charCodeAt(2) === SLASH_CODE;
    };
    checkPath.isNotRelative = isNotRelative;
    checkPath.convert = (p) => p;
    var convertPath = (target) => isString(target) && checkPath.convert(target);
    var Ignore = class {
      constructor({
        ignorecase = true,
        ignoreCase = ignorecase,
        allowRelativePaths = false
      } = {}) {
        define(this, KEY_IGNORE, true);
        this._rules = new RuleManager(ignoreCase);
        this._strictPathCheck = !allowRelativePaths;
        this._initCache();
      }
      _initCache() {
        this._ignoreCache = /* @__PURE__ */ Object.create(null);
        this._testCache = /* @__PURE__ */ Object.create(null);
      }
      add(pattern) {
        if (this._rules.add(pattern)) {
          this._initCache();
        }
        return this;
      }
      // legacy
      addPattern(pattern) {
        return this.add(pattern);
      }
      // @returns {TestResult}
      _test(originalPath, cache, path3) {
        checkPath(
          path3,
          originalPath,
          this._strictPathCheck ? throwError : RETURN_FALSE
        );
        return path3 ? this._t(path3, cache) : {
          ignored: false,
          unignored: false
        };
      }
      checkIgnore(target) {
        const path3 = convertPath(target);
        if (!path3 || path3.charCodeAt(path3.length - 1) !== SLASH_CODE) {
          return this._test(target, this._testCache, path3);
        }
        const dir = this._t(path3, this._testCache);
        if (dir.ignored) {
          return dir;
        }
        const literal = this._rules.testLiteral(path3);
        return literal.ignored || literal.unignored ? literal : dir;
      }
      _t(path3, cache) {
        const cached = cache[path3];
        if (cached) {
          return cached;
        }
        const parentPath = parentOf2(path3);
        const parent = parentPath ? this._t(parentPath, cache) : UNDEFINED;
        return cache[path3] = parent && parent.ignored ? parent : this._rules.test(path3, MODE_IGNORE);
      }
      ignores(path3) {
        return this._test(path3, this._ignoreCache, convertPath(path3)).ignored;
      }
      createFilter() {
        return (path3) => !this.ignores(path3);
      }
      filter(paths) {
        return makeArray(paths).filter(this.createFilter());
      }
      // @returns {TestResult}
      test(path3) {
        return this._test(path3, this._testCache, convertPath(path3));
      }
    };
    var factory = (options) => new Ignore(options);
    var isPathValid = (path3) => checkPath(convertPath(path3), path3, RETURN_FALSE);
    var setupWindows = () => {
      const makePosix = (str) => /^\\\\\?\\/.test(str) || /["<>|\u0000-\u001F]+/u.test(str) ? str : str.replace(/\\/g, "/");
      checkPath.convert = makePosix;
      const REGEX_TEST_WINDOWS_PATH_ABSOLUTE = /^[a-z]:\//i;
      checkPath.isNotRelative = (path3) => REGEX_TEST_WINDOWS_PATH_ABSOLUTE.test(path3) || isNotRelative(path3);
    };
    if (
      // Detect `process` so that it can run in browsers.
      typeof process !== "undefined" && process.platform === "win32"
    ) {
      setupWindows();
    }
    module2.exports = factory;
    factory.default = factory;
    module2.exports.isPathValid = isPathValid;
    define(module2.exports, /* @__PURE__ */ Symbol.for("setupWindows"), setupWindows);
  }
});

// ../../node_modules/web-tree-sitter/tree-sitter.js
var require_tree_sitter = __commonJS({
  "../../node_modules/web-tree-sitter/tree-sitter.js"(exports, module) {
    var Module = void 0 !== Module ? Module : {};
    var TreeSitter = (function() {
      var initPromise, document = "object" == typeof window ? { currentScript: window.document.currentScript } : null;
      class Parser {
        constructor() {
          this.initialize();
        }
        initialize() {
          throw new Error("cannot construct a Parser before calling `init()`");
        }
        static init(moduleOptions) {
          return initPromise || (Module = Object.assign({}, Module, moduleOptions), initPromise = new Promise(((resolveInitPromise) => {
            var moduleOverrides = Object.assign({}, Module), arguments_ = [], thisProgram = "./this.program", quit_ = (e, t) => {
              throw t;
            }, ENVIRONMENT_IS_WEB = "object" == typeof window, ENVIRONMENT_IS_WORKER = "function" == typeof importScripts, ENVIRONMENT_IS_NODE = "object" == typeof process && "object" == typeof process.versions && "string" == typeof process.versions.node, scriptDirectory = "", read_, readAsync, readBinary;
            function locateFile(e) {
              return Module.locateFile ? Module.locateFile(e, scriptDirectory) : scriptDirectory + e;
            }
            if (ENVIRONMENT_IS_NODE) {
              var fs = __require("fs"), nodePath = __require("path");
              scriptDirectory = ENVIRONMENT_IS_WORKER ? nodePath.dirname(scriptDirectory) + "/" : __dirname + "/", read_ = (e, t) => (e = isFileURI(e) ? new URL(e) : nodePath.normalize(e), fs.readFileSync(e, t ? void 0 : "utf8")), readBinary = (e) => {
                var t = read_(e, true);
                return t.buffer || (t = new Uint8Array(t)), t;
              }, readAsync = (e, t, _, s = true) => {
                e = isFileURI(e) ? new URL(e) : nodePath.normalize(e), fs.readFile(e, s ? void 0 : "utf8", ((e2, r2) => {
                  e2 ? _(e2) : t(s ? r2.buffer : r2);
                }));
              }, !Module.thisProgram && process.argv.length > 1 && (thisProgram = process.argv[1].replace(/\\/g, "/")), arguments_ = process.argv.slice(2), "undefined" != typeof module && (module.exports = Module), quit_ = (e, t) => {
                throw process.exitCode = e, t;
              };
            } else (ENVIRONMENT_IS_WEB || ENVIRONMENT_IS_WORKER) && (ENVIRONMENT_IS_WORKER ? scriptDirectory = self.location.href : void 0 !== document && document.currentScript && (scriptDirectory = document.currentScript.src), scriptDirectory = scriptDirectory.startsWith("blob:") ? "" : scriptDirectory.substr(0, scriptDirectory.replace(/[?#].*/, "").lastIndexOf("/") + 1), read_ = (e) => {
              var t = new XMLHttpRequest();
              return t.open("GET", e, false), t.send(null), t.responseText;
            }, ENVIRONMENT_IS_WORKER && (readBinary = (e) => {
              var t = new XMLHttpRequest();
              return t.open("GET", e, false), t.responseType = "arraybuffer", t.send(null), new Uint8Array(t.response);
            }), readAsync = (e, t, _) => {
              var s = new XMLHttpRequest();
              s.open("GET", e, true), s.responseType = "arraybuffer", s.onload = () => {
                200 == s.status || 0 == s.status && s.response ? t(s.response) : _();
              }, s.onerror = _, s.send(null);
            });
            var out = Module.print || console.log.bind(console), err = Module.printErr || console.error.bind(console);
            Object.assign(Module, moduleOverrides), moduleOverrides = null, Module.arguments && (arguments_ = Module.arguments), Module.thisProgram && (thisProgram = Module.thisProgram), Module.quit && (quit_ = Module.quit);
            var dynamicLibraries = Module.dynamicLibraries || [], wasmBinary, wasmMemory;
            Module.wasmBinary && (wasmBinary = Module.wasmBinary), "object" != typeof WebAssembly && abort("no native wasm support detected");
            var ABORT = false, EXITSTATUS, HEAP8, HEAPU8, HEAP16, HEAPU16, HEAP32, HEAPU32, HEAPF32, HEAPF64;
            function updateMemoryViews() {
              var e = wasmMemory.buffer;
              Module.HEAP8 = HEAP8 = new Int8Array(e), Module.HEAP16 = HEAP16 = new Int16Array(e), Module.HEAPU8 = HEAPU8 = new Uint8Array(e), Module.HEAPU16 = HEAPU16 = new Uint16Array(e), Module.HEAP32 = HEAP32 = new Int32Array(e), Module.HEAPU32 = HEAPU32 = new Uint32Array(e), Module.HEAPF32 = HEAPF32 = new Float32Array(e), Module.HEAPF64 = HEAPF64 = new Float64Array(e);
            }
            var INITIAL_MEMORY = Module.INITIAL_MEMORY || 33554432;
            wasmMemory = Module.wasmMemory ? Module.wasmMemory : new WebAssembly.Memory({ initial: INITIAL_MEMORY / 65536, maximum: 32768 }), updateMemoryViews(), INITIAL_MEMORY = wasmMemory.buffer.byteLength;
            var __ATPRERUN__ = [], __ATINIT__ = [], __ATMAIN__ = [], __ATPOSTRUN__ = [], __RELOC_FUNCS__ = [], runtimeInitialized = false;
            function preRun() {
              if (Module.preRun) for ("function" == typeof Module.preRun && (Module.preRun = [Module.preRun]); Module.preRun.length; ) addOnPreRun(Module.preRun.shift());
              callRuntimeCallbacks(__ATPRERUN__);
            }
            function initRuntime() {
              runtimeInitialized = true, callRuntimeCallbacks(__RELOC_FUNCS__), callRuntimeCallbacks(__ATINIT__);
            }
            function preMain() {
              callRuntimeCallbacks(__ATMAIN__);
            }
            function postRun() {
              if (Module.postRun) for ("function" == typeof Module.postRun && (Module.postRun = [Module.postRun]); Module.postRun.length; ) addOnPostRun(Module.postRun.shift());
              callRuntimeCallbacks(__ATPOSTRUN__);
            }
            function addOnPreRun(e) {
              __ATPRERUN__.unshift(e);
            }
            function addOnInit(e) {
              __ATINIT__.unshift(e);
            }
            function addOnPostRun(e) {
              __ATPOSTRUN__.unshift(e);
            }
            var runDependencies = 0, runDependencyWatcher = null, dependenciesFulfilled = null;
            function getUniqueRunDependency(e) {
              return e;
            }
            function addRunDependency(e) {
              runDependencies++, Module.monitorRunDependencies?.(runDependencies);
            }
            function removeRunDependency(e) {
              if (runDependencies--, Module.monitorRunDependencies?.(runDependencies), 0 == runDependencies && (null !== runDependencyWatcher && (clearInterval(runDependencyWatcher), runDependencyWatcher = null), dependenciesFulfilled)) {
                var t = dependenciesFulfilled;
                dependenciesFulfilled = null, t();
              }
            }
            function abort(e) {
              throw Module.onAbort?.(e), err(e = "Aborted(" + e + ")"), ABORT = true, EXITSTATUS = 1, e += ". Build with -sASSERTIONS for more info.", new WebAssembly.RuntimeError(e);
            }
            var dataURIPrefix = "data:application/octet-stream;base64,", isDataURI = (e) => e.startsWith(dataURIPrefix), isFileURI = (e) => e.startsWith("file://"), wasmBinaryFile;
            function getBinarySync(e) {
              if (e == wasmBinaryFile && wasmBinary) return new Uint8Array(wasmBinary);
              if (readBinary) return readBinary(e);
              throw "both async and sync fetching of the wasm failed";
            }
            function getBinaryPromise(e) {
              if (!wasmBinary && (ENVIRONMENT_IS_WEB || ENVIRONMENT_IS_WORKER)) {
                if ("function" == typeof fetch && !isFileURI(e)) return fetch(e, { credentials: "same-origin" }).then(((t) => {
                  if (!t.ok) throw `failed to load wasm binary file at '${e}'`;
                  return t.arrayBuffer();
                })).catch((() => getBinarySync(e)));
                if (readAsync) return new Promise(((t, _) => {
                  readAsync(e, ((e2) => t(new Uint8Array(e2))), _);
                }));
              }
              return Promise.resolve().then((() => getBinarySync(e)));
            }
            function instantiateArrayBuffer(e, t, _) {
              return getBinaryPromise(e).then(((e2) => WebAssembly.instantiate(e2, t))).then(_, ((e2) => {
                err(`failed to asynchronously prepare wasm: ${e2}`), abort(e2);
              }));
            }
            function instantiateAsync(e, t, _, s) {
              return e || "function" != typeof WebAssembly.instantiateStreaming || isDataURI(t) || isFileURI(t) || ENVIRONMENT_IS_NODE || "function" != typeof fetch ? instantiateArrayBuffer(t, _, s) : fetch(t, { credentials: "same-origin" }).then(((e2) => WebAssembly.instantiateStreaming(e2, _).then(s, (function(e3) {
                return err(`wasm streaming compile failed: ${e3}`), err("falling back to ArrayBuffer instantiation"), instantiateArrayBuffer(t, _, s);
              }))));
            }
            function createWasm() {
              var e = { env: wasmImports, wasi_snapshot_preview1: wasmImports, "GOT.mem": new Proxy(wasmImports, GOTHandler), "GOT.func": new Proxy(wasmImports, GOTHandler) };
              function t(e2, t2) {
                wasmExports = e2.exports, wasmExports = relocateExports(wasmExports, 1024);
                var _ = getDylinkMetadata(t2);
                return _.neededDynlibs && (dynamicLibraries = _.neededDynlibs.concat(dynamicLibraries)), mergeLibSymbols(wasmExports, "main"), LDSO.init(), loadDylibs(), addOnInit(wasmExports.__wasm_call_ctors), __RELOC_FUNCS__.push(wasmExports.__wasm_apply_data_relocs), removeRunDependency("wasm-instantiate"), wasmExports;
              }
              if (addRunDependency("wasm-instantiate"), Module.instantiateWasm) try {
                return Module.instantiateWasm(e, t);
              } catch (e2) {
                return err(`Module.instantiateWasm callback failed with error: ${e2}`), false;
              }
              return instantiateAsync(wasmBinary, wasmBinaryFile, e, (function(e2) {
                t(e2.instance, e2.module);
              })), {};
            }
            wasmBinaryFile = "tree-sitter.wasm", isDataURI(wasmBinaryFile) || (wasmBinaryFile = locateFile(wasmBinaryFile));
            var ASM_CONSTS = {};
            function ExitStatus(e) {
              this.name = "ExitStatus", this.message = `Program terminated with exit(${e})`, this.status = e;
            }
            var GOT = {}, currentModuleWeakSymbols = /* @__PURE__ */ new Set([]), GOTHandler = { get(e, t) {
              var _ = GOT[t];
              return _ || (_ = GOT[t] = new WebAssembly.Global({ value: "i32", mutable: true })), currentModuleWeakSymbols.has(t) || (_.required = true), _;
            } }, callRuntimeCallbacks = (e) => {
              for (; e.length > 0; ) e.shift()(Module);
            }, UTF8Decoder = "undefined" != typeof TextDecoder ? new TextDecoder("utf8") : void 0, UTF8ArrayToString = (e, t, _) => {
              for (var s = t + _, r2 = t; e[r2] && !(r2 >= s); ) ++r2;
              if (r2 - t > 16 && e.buffer && UTF8Decoder) return UTF8Decoder.decode(e.subarray(t, r2));
              for (var a = ""; t < r2; ) {
                var o = e[t++];
                if (128 & o) {
                  var n = 63 & e[t++];
                  if (192 != (224 & o)) {
                    var l = 63 & e[t++];
                    if ((o = 224 == (240 & o) ? (15 & o) << 12 | n << 6 | l : (7 & o) << 18 | n << 12 | l << 6 | 63 & e[t++]) < 65536) a += String.fromCharCode(o);
                    else {
                      var d = o - 65536;
                      a += String.fromCharCode(55296 | d >> 10, 56320 | 1023 & d);
                    }
                  } else a += String.fromCharCode((31 & o) << 6 | n);
                } else a += String.fromCharCode(o);
              }
              return a;
            }, getDylinkMetadata = (e) => {
              var t = 0, _ = 0;
              function s() {
                for (var _2 = 0, s2 = 1; ; ) {
                  var r3 = e[t++];
                  if (_2 += (127 & r3) * s2, s2 *= 128, !(128 & r3)) break;
                }
                return _2;
              }
              function r2() {
                var _2 = s();
                return UTF8ArrayToString(e, (t += _2) - _2, _2);
              }
              function a(e2, t2) {
                if (e2) throw new Error(t2);
              }
              var o = "dylink.0";
              if (e instanceof WebAssembly.Module) {
                var n = WebAssembly.Module.customSections(e, o);
                0 === n.length && (o = "dylink", n = WebAssembly.Module.customSections(e, o)), a(0 === n.length, "need dylink section"), _ = (e = new Uint8Array(n[0])).length;
              } else {
                a(!(1836278016 == new Uint32Array(new Uint8Array(e.subarray(0, 24)).buffer)[0]), "need to see wasm magic number"), a(0 !== e[8], "need the dylink section to be first"), t = 9;
                var l = s();
                _ = t + l, o = r2();
              }
              var d = { neededDynlibs: [], tlsExports: /* @__PURE__ */ new Set(), weakImports: /* @__PURE__ */ new Set() };
              if ("dylink" == o) {
                d.memorySize = s(), d.memoryAlign = s(), d.tableSize = s(), d.tableAlign = s();
                for (var u = s(), m = 0; m < u; ++m) {
                  var c = r2();
                  d.neededDynlibs.push(c);
                }
              } else {
                a("dylink.0" !== o);
                for (; t < _; ) {
                  var w = e[t++], p = s();
                  if (1 === w) d.memorySize = s(), d.memoryAlign = s(), d.tableSize = s(), d.tableAlign = s();
                  else if (2 === w) for (u = s(), m = 0; m < u; ++m) c = r2(), d.neededDynlibs.push(c);
                  else if (3 === w) for (var h = s(); h--; ) {
                    var g = r2();
                    256 & s() && d.tlsExports.add(g);
                  }
                  else if (4 === w) for (h = s(); h--; ) {
                    r2(), g = r2();
                    1 == (3 & s()) && d.weakImports.add(g);
                  }
                  else t += p;
                }
              }
              return d;
            };
            function getValue(e, t = "i8") {
              switch (t.endsWith("*") && (t = "*"), t) {
                case "i1":
                case "i8":
                  return HEAP8[e];
                case "i16":
                  return HEAP16[e >> 1];
                case "i32":
                  return HEAP32[e >> 2];
                case "i64":
                  abort("to do getValue(i64) use WASM_BIGINT");
                case "float":
                  return HEAPF32[e >> 2];
                case "double":
                  return HEAPF64[e >> 3];
                case "*":
                  return HEAPU32[e >> 2];
                default:
                  abort(`invalid type for getValue: ${t}`);
              }
            }
            var newDSO = (e, t, _) => {
              var s = { refcount: 1 / 0, name: e, exports: _, global: true };
              return LDSO.loadedLibsByName[e] = s, null != t && (LDSO.loadedLibsByHandle[t] = s), s;
            }, LDSO = { loadedLibsByName: {}, loadedLibsByHandle: {}, init() {
              newDSO("__main__", 0, wasmImports);
            } }, ___heap_base = 78096, zeroMemory = (e, t) => (HEAPU8.fill(0, e, e + t), e), alignMemory = (e, t) => Math.ceil(e / t) * t, getMemory = (e) => {
              if (runtimeInitialized) return zeroMemory(_malloc(e), e);
              var t = ___heap_base, _ = t + alignMemory(e, 16);
              return ___heap_base = _, GOT.__heap_base.value = _, t;
            }, isInternalSym = (e) => ["__cpp_exception", "__c_longjmp", "__wasm_apply_data_relocs", "__dso_handle", "__tls_size", "__tls_align", "__set_stack_limits", "_emscripten_tls_init", "__wasm_init_tls", "__wasm_call_ctors", "__start_em_asm", "__stop_em_asm", "__start_em_js", "__stop_em_js"].includes(e) || e.startsWith("__em_js__"), uleb128Encode = (e, t) => {
              e < 128 ? t.push(e) : t.push(e % 128 | 128, e >> 7);
            }, sigToWasmTypes = (e) => {
              for (var t = { i: "i32", j: "i64", f: "f32", d: "f64", e: "externref", p: "i32" }, _ = { parameters: [], results: "v" == e[0] ? [] : [t[e[0]]] }, s = 1; s < e.length; ++s) _.parameters.push(t[e[s]]);
              return _;
            }, generateFuncType = (e, t) => {
              var _ = e.slice(0, 1), s = e.slice(1), r2 = { i: 127, p: 127, j: 126, f: 125, d: 124, e: 111 };
              t.push(96), uleb128Encode(s.length, t);
              for (var a = 0; a < s.length; ++a) t.push(r2[s[a]]);
              "v" == _ ? t.push(0) : t.push(1, r2[_]);
            }, convertJsFunctionToWasm = (e, t) => {
              if ("function" == typeof WebAssembly.Function) return new WebAssembly.Function(sigToWasmTypes(t), e);
              var _ = [1];
              generateFuncType(t, _);
              var s = [0, 97, 115, 109, 1, 0, 0, 0, 1];
              uleb128Encode(_.length, s), s.push(..._), s.push(2, 7, 1, 1, 101, 1, 102, 0, 0, 7, 5, 1, 1, 102, 0, 0);
              var r2 = new WebAssembly.Module(new Uint8Array(s));
              return new WebAssembly.Instance(r2, { e: { f: e } }).exports.f;
            }, wasmTableMirror = [], wasmTable = new WebAssembly.Table({ initial: 27, element: "anyfunc" }), getWasmTableEntry = (e) => {
              var t = wasmTableMirror[e];
              return t || (e >= wasmTableMirror.length && (wasmTableMirror.length = e + 1), wasmTableMirror[e] = t = wasmTable.get(e)), t;
            }, updateTableMap = (e, t) => {
              if (functionsInTableMap) for (var _ = e; _ < e + t; _++) {
                var s = getWasmTableEntry(_);
                s && functionsInTableMap.set(s, _);
              }
            }, functionsInTableMap, getFunctionAddress = (e) => (functionsInTableMap || (functionsInTableMap = /* @__PURE__ */ new WeakMap(), updateTableMap(0, wasmTable.length)), functionsInTableMap.get(e) || 0), freeTableIndexes = [], getEmptyTableSlot = () => {
              if (freeTableIndexes.length) return freeTableIndexes.pop();
              try {
                wasmTable.grow(1);
              } catch (e) {
                if (!(e instanceof RangeError)) throw e;
                throw "Unable to grow wasm table. Set ALLOW_TABLE_GROWTH.";
              }
              return wasmTable.length - 1;
            }, setWasmTableEntry = (e, t) => {
              wasmTable.set(e, t), wasmTableMirror[e] = wasmTable.get(e);
            }, addFunction = (e, t) => {
              var _ = getFunctionAddress(e);
              if (_) return _;
              var s = getEmptyTableSlot();
              try {
                setWasmTableEntry(s, e);
              } catch (_2) {
                if (!(_2 instanceof TypeError)) throw _2;
                var r2 = convertJsFunctionToWasm(e, t);
                setWasmTableEntry(s, r2);
              }
              return functionsInTableMap.set(e, s), s;
            }, updateGOT = (e, t) => {
              for (var _ in e) if (!isInternalSym(_)) {
                var s = e[_];
                _.startsWith("orig$") && (_ = _.split("$")[1], t = true), GOT[_] ||= new WebAssembly.Global({ value: "i32", mutable: true }), (t || 0 == GOT[_].value) && ("function" == typeof s ? GOT[_].value = addFunction(s) : "number" == typeof s ? GOT[_].value = s : err(`unhandled export type for '${_}': ${typeof s}`));
              }
            }, relocateExports = (e, t, _) => {
              var s = {};
              for (var r2 in e) {
                var a = e[r2];
                "object" == typeof a && (a = a.value), "number" == typeof a && (a += t), s[r2] = a;
              }
              return updateGOT(s, _), s;
            }, isSymbolDefined = (e) => {
              var t = wasmImports[e];
              return !(!t || t.stub);
            }, dynCallLegacy = (e, t, _) => (0, Module["dynCall_" + e])(t, ..._), dynCall = (e, t, _ = []) => e.includes("j") ? dynCallLegacy(e, t, _) : getWasmTableEntry(t)(..._), createInvokeFunction = (e) => function() {
              var t = stackSave();
              try {
                return dynCall(e, arguments[0], Array.prototype.slice.call(arguments, 1));
              } catch (e2) {
                if (stackRestore(t), e2 !== e2 + 0) throw e2;
                _setThrew(1, 0);
              }
            }, resolveGlobalSymbol = (e, t = false) => {
              var _;
              return t && "orig$" + e in wasmImports && (e = "orig$" + e), isSymbolDefined(e) ? _ = wasmImports[e] : e.startsWith("invoke_") && (_ = wasmImports[e] = createInvokeFunction(e.split("_")[1])), { sym: _, name: e };
            }, UTF8ToString = (e, t) => e ? UTF8ArrayToString(HEAPU8, e, t) : "", loadWebAssemblyModule = (binary, flags, libName, localScope, handle) => {
              var metadata = getDylinkMetadata(binary);
              function loadModule() {
                var firstLoad = !handle || !HEAP8[handle + 8];
                if (firstLoad) {
                  var memAlign = Math.pow(2, metadata.memoryAlign), memoryBase = metadata.memorySize ? alignMemory(getMemory(metadata.memorySize + memAlign), memAlign) : 0, tableBase = metadata.tableSize ? wasmTable.length : 0;
                  handle && (HEAP8[handle + 8] = 1, HEAPU32[handle + 12 >> 2] = memoryBase, HEAP32[handle + 16 >> 2] = metadata.memorySize, HEAPU32[handle + 20 >> 2] = tableBase, HEAP32[handle + 24 >> 2] = metadata.tableSize);
                } else memoryBase = HEAPU32[handle + 12 >> 2], tableBase = HEAPU32[handle + 20 >> 2];
                var tableGrowthNeeded = tableBase + metadata.tableSize - wasmTable.length, moduleExports;
                function resolveSymbol(e) {
                  var t = resolveGlobalSymbol(e).sym;
                  return !t && localScope && (t = localScope[e]), t || (t = moduleExports[e]), t;
                }
                tableGrowthNeeded > 0 && wasmTable.grow(tableGrowthNeeded);
                var proxyHandler = { get(e, t) {
                  switch (t) {
                    case "__memory_base":
                      return memoryBase;
                    case "__table_base":
                      return tableBase;
                  }
                  if (t in wasmImports && !wasmImports[t].stub) return wasmImports[t];
                  var _;
                  t in e || (e[t] = (...e2) => (_ ||= resolveSymbol(t), _(...e2)));
                  return e[t];
                } }, proxy = new Proxy({}, proxyHandler), info = { "GOT.mem": new Proxy({}, GOTHandler), "GOT.func": new Proxy({}, GOTHandler), env: proxy, wasi_snapshot_preview1: proxy };
                function postInstantiation(module, instance) {
                  function addEmAsm(addr, body) {
                    for (var args = [], arity = 0; arity < 16 && -1 != body.indexOf("$" + arity); arity++) args.push("$" + arity);
                    args = args.join(",");
                    var func = `(${args}) => { ${body} };`;
                    ASM_CONSTS[start] = eval(func);
                  }
                  if (updateTableMap(tableBase, metadata.tableSize), moduleExports = relocateExports(instance.exports, memoryBase), flags.allowUndefined || reportUndefinedSymbols(), "__start_em_asm" in moduleExports) for (var start = moduleExports.__start_em_asm, stop = moduleExports.__stop_em_asm; start < stop; ) {
                    var jsString = UTF8ToString(start);
                    addEmAsm(start, jsString), start = HEAPU8.indexOf(0, start) + 1;
                  }
                  function addEmJs(name, cSig, body) {
                    var jsArgs = [];
                    if (cSig = cSig.slice(1, -1), "void" != cSig) for (var i in cSig = cSig.split(","), cSig) {
                      var jsArg = cSig[i].split(" ").pop();
                      jsArgs.push(jsArg.replace("*", ""));
                    }
                    var func = `(${jsArgs}) => ${body};`;
                    moduleExports[name] = eval(func);
                  }
                  for (var name in moduleExports) if (name.startsWith("__em_js__")) {
                    var start = moduleExports[name], jsString = UTF8ToString(start), parts = jsString.split("<::>");
                    addEmJs(name.replace("__em_js__", ""), parts[0], parts[1]), delete moduleExports[name];
                  }
                  var applyRelocs = moduleExports.__wasm_apply_data_relocs;
                  applyRelocs && (runtimeInitialized ? applyRelocs() : __RELOC_FUNCS__.push(applyRelocs));
                  var init = moduleExports.__wasm_call_ctors;
                  return init && (runtimeInitialized ? init() : __ATINIT__.push(init)), moduleExports;
                }
                if (flags.loadAsync) {
                  if (binary instanceof WebAssembly.Module) {
                    var instance = new WebAssembly.Instance(binary, info);
                    return Promise.resolve(postInstantiation(binary, instance));
                  }
                  return WebAssembly.instantiate(binary, info).then(((e) => postInstantiation(e.module, e.instance)));
                }
                var module = binary instanceof WebAssembly.Module ? binary : new WebAssembly.Module(binary), instance = new WebAssembly.Instance(module, info);
                return postInstantiation(module, instance);
              }
              return currentModuleWeakSymbols = metadata.weakImports, flags.loadAsync ? metadata.neededDynlibs.reduce(((e, t) => e.then((() => loadDynamicLibrary(t, flags)))), Promise.resolve()).then(loadModule) : (metadata.neededDynlibs.forEach(((e) => loadDynamicLibrary(e, flags, localScope))), loadModule());
            }, mergeLibSymbols = (e, t) => {
              for (var [_, s] of Object.entries(e)) {
                const e2 = (e3) => {
                  isSymbolDefined(e3) || (wasmImports[e3] = s);
                };
                e2(_);
                const t2 = "__main_argc_argv";
                "main" == _ && e2(t2), _ == t2 && e2("main"), _.startsWith("dynCall_") && !Module.hasOwnProperty(_) && (Module[_] = s);
              }
            }, asyncLoad = (e, t, _, s) => {
              var r2 = s ? "" : getUniqueRunDependency(`al ${e}`);
              readAsync(e, ((e2) => {
                t(new Uint8Array(e2)), r2 && removeRunDependency(r2);
              }), ((t2) => {
                if (!_) throw `Loading data file "${e}" failed.`;
                _();
              })), r2 && addRunDependency(r2);
            };
            function loadDynamicLibrary(e, t = { global: true, nodelete: true }, _, s) {
              var r2 = LDSO.loadedLibsByName[e];
              if (r2) return t.global ? r2.global || (r2.global = true, mergeLibSymbols(r2.exports, e)) : _ && Object.assign(_, r2.exports), t.nodelete && r2.refcount !== 1 / 0 && (r2.refcount = 1 / 0), r2.refcount++, s && (LDSO.loadedLibsByHandle[s] = r2), !t.loadAsync || Promise.resolve(true);
              function a() {
                if (s) {
                  var _2 = HEAPU32[s + 28 >> 2], r3 = HEAPU32[s + 32 >> 2];
                  if (_2 && r3) {
                    var a2 = HEAP8.slice(_2, _2 + r3);
                    return t.loadAsync ? Promise.resolve(a2) : a2;
                  }
                }
                var o2 = locateFile(e);
                if (t.loadAsync) return new Promise((function(e2, t2) {
                  asyncLoad(o2, e2, t2);
                }));
                if (!readBinary) throw new Error(`${o2}: file not found, and synchronous loading of external files is not available`);
                return readBinary(o2);
              }
              function o() {
                return t.loadAsync ? a().then(((r3) => loadWebAssemblyModule(r3, t, e, _, s))) : loadWebAssemblyModule(a(), t, e, _, s);
              }
              function n(t2) {
                r2.global ? mergeLibSymbols(t2, e) : _ && Object.assign(_, t2), r2.exports = t2;
              }
              return (r2 = newDSO(e, s, "loading")).refcount = t.nodelete ? 1 / 0 : 1, r2.global = t.global, t.loadAsync ? o().then(((e2) => (n(e2), true))) : (n(o()), true);
            }
            var reportUndefinedSymbols = () => {
              for (var [e, t] of Object.entries(GOT)) if (0 == t.value) {
                var _ = resolveGlobalSymbol(e, true).sym;
                if (!_ && !t.required) continue;
                if ("function" == typeof _) t.value = addFunction(_, _.sig);
                else {
                  if ("number" != typeof _) throw new Error(`bad export type for '${e}': ${typeof _}`);
                  t.value = _;
                }
              }
            }, loadDylibs = () => {
              dynamicLibraries.length ? (addRunDependency("loadDylibs"), dynamicLibraries.reduce(((e, t) => e.then((() => loadDynamicLibrary(t, { loadAsync: true, global: true, nodelete: true, allowUndefined: true })))), Promise.resolve()).then((() => {
                reportUndefinedSymbols(), removeRunDependency("loadDylibs");
              }))) : reportUndefinedSymbols();
            }, noExitRuntime = Module.noExitRuntime || true;
            function setValue(e, t, _ = "i8") {
              switch (_.endsWith("*") && (_ = "*"), _) {
                case "i1":
                case "i8":
                  HEAP8[e] = t;
                  break;
                case "i16":
                  HEAP16[e >> 1] = t;
                  break;
                case "i32":
                  HEAP32[e >> 2] = t;
                  break;
                case "i64":
                  abort("to do setValue(i64) use WASM_BIGINT");
                case "float":
                  HEAPF32[e >> 2] = t;
                  break;
                case "double":
                  HEAPF64[e >> 3] = t;
                  break;
                case "*":
                  HEAPU32[e >> 2] = t;
                  break;
                default:
                  abort(`invalid type for setValue: ${_}`);
              }
            }
            var ___memory_base = new WebAssembly.Global({ value: "i32", mutable: false }, 1024), ___stack_pointer = new WebAssembly.Global({ value: "i32", mutable: true }, 78096), ___table_base = new WebAssembly.Global({ value: "i32", mutable: false }, 1), nowIsMonotonic = 1, __emscripten_get_now_is_monotonic = () => nowIsMonotonic;
            __emscripten_get_now_is_monotonic.sig = "i";
            var _abort = () => {
              abort("");
            };
            _abort.sig = "v";
            var _emscripten_date_now = () => Date.now(), _emscripten_get_now;
            _emscripten_date_now.sig = "d", _emscripten_get_now = () => performance.now(), _emscripten_get_now.sig = "d";
            var _emscripten_memcpy_js = (e, t, _) => HEAPU8.copyWithin(e, t, t + _);
            _emscripten_memcpy_js.sig = "vppp";
            var getHeapMax = () => 2147483648, growMemory = (e) => {
              var t = (e - wasmMemory.buffer.byteLength + 65535) / 65536;
              try {
                return wasmMemory.grow(t), updateMemoryViews(), 1;
              } catch (e2) {
              }
            }, _emscripten_resize_heap = (e) => {
              var t = HEAPU8.length;
              e >>>= 0;
              var _ = getHeapMax();
              if (e > _) return false;
              for (var s, r2, a = 1; a <= 4; a *= 2) {
                var o = t * (1 + 0.2 / a);
                o = Math.min(o, e + 100663296);
                var n = Math.min(_, (s = Math.max(e, o)) + ((r2 = 65536) - s % r2) % r2);
                if (growMemory(n)) return true;
              }
              return false;
            };
            _emscripten_resize_heap.sig = "ip";
            var _fd_close = (e) => 52;
            _fd_close.sig = "ii";
            var convertI32PairToI53Checked = (e, t) => t + 2097152 >>> 0 < 4194305 - !!e ? (e >>> 0) + 4294967296 * t : NaN;
            function _fd_seek(e, t, _, s, r2) {
              convertI32PairToI53Checked(t, _);
              return 70;
            }
            _fd_seek.sig = "iiiiip";
            var printCharBuffers = [null, [], []], printChar = (e, t) => {
              var _ = printCharBuffers[e];
              0 === t || 10 === t ? ((1 === e ? out : err)(UTF8ArrayToString(_, 0)), _.length = 0) : _.push(t);
            }, SYSCALLS = { varargs: void 0, get() {
              var e = HEAP32[+SYSCALLS.varargs >> 2];
              return SYSCALLS.varargs += 4, e;
            }, getp: () => SYSCALLS.get(), getStr: (e) => UTF8ToString(e) }, _fd_write = (e, t, _, s) => {
              for (var r2 = 0, a = 0; a < _; a++) {
                var o = HEAPU32[t >> 2], n = HEAPU32[t + 4 >> 2];
                t += 8;
                for (var l = 0; l < n; l++) printChar(e, HEAPU8[o + l]);
                r2 += n;
              }
              return HEAPU32[s >> 2] = r2, 0;
            };
            function _tree_sitter_log_callback(e, t) {
              if (currentLogCallback) {
                const _ = UTF8ToString(t);
                currentLogCallback(_, 0 !== e);
              }
            }
            function _tree_sitter_parse_callback(e, t, _, s, r2) {
              const a = currentParseCallback(t, { row: _, column: s });
              "string" == typeof a ? (setValue(r2, a.length, "i32"), stringToUTF16(a, e, 10240)) : setValue(r2, 0, "i32");
            }
            _fd_write.sig = "iippp";
            var runtimeKeepaliveCounter = 0, keepRuntimeAlive = () => noExitRuntime || runtimeKeepaliveCounter > 0, _proc_exit = (e) => {
              EXITSTATUS = e, keepRuntimeAlive() || (Module.onExit?.(e), ABORT = true), quit_(e, new ExitStatus(e));
            };
            _proc_exit.sig = "vi";
            var exitJS = (e, t) => {
              EXITSTATUS = e, _proc_exit(e);
            }, handleException = (e) => {
              if (e instanceof ExitStatus || "unwind" == e) return EXITSTATUS;
              quit_(1, e);
            }, lengthBytesUTF8 = (e) => {
              for (var t = 0, _ = 0; _ < e.length; ++_) {
                var s = e.charCodeAt(_);
                s <= 127 ? t++ : s <= 2047 ? t += 2 : s >= 55296 && s <= 57343 ? (t += 4, ++_) : t += 3;
              }
              return t;
            }, stringToUTF8Array = (e, t, _, s) => {
              if (!(s > 0)) return 0;
              for (var r2 = _, a = _ + s - 1, o = 0; o < e.length; ++o) {
                var n = e.charCodeAt(o);
                if (n >= 55296 && n <= 57343) n = 65536 + ((1023 & n) << 10) | 1023 & e.charCodeAt(++o);
                if (n <= 127) {
                  if (_ >= a) break;
                  t[_++] = n;
                } else if (n <= 2047) {
                  if (_ + 1 >= a) break;
                  t[_++] = 192 | n >> 6, t[_++] = 128 | 63 & n;
                } else if (n <= 65535) {
                  if (_ + 2 >= a) break;
                  t[_++] = 224 | n >> 12, t[_++] = 128 | n >> 6 & 63, t[_++] = 128 | 63 & n;
                } else {
                  if (_ + 3 >= a) break;
                  t[_++] = 240 | n >> 18, t[_++] = 128 | n >> 12 & 63, t[_++] = 128 | n >> 6 & 63, t[_++] = 128 | 63 & n;
                }
              }
              return t[_] = 0, _ - r2;
            }, stringToUTF8 = (e, t, _) => stringToUTF8Array(e, HEAPU8, t, _), stringToUTF8OnStack = (e) => {
              var t = lengthBytesUTF8(e) + 1, _ = stackAlloc(t);
              return stringToUTF8(e, _, t), _;
            }, stringToUTF16 = (e, t, _) => {
              if (_ ??= 2147483647, _ < 2) return 0;
              for (var s = t, r2 = (_ -= 2) < 2 * e.length ? _ / 2 : e.length, a = 0; a < r2; ++a) {
                var o = e.charCodeAt(a);
                HEAP16[t >> 1] = o, t += 2;
              }
              return HEAP16[t >> 1] = 0, t - s;
            }, AsciiToString = (e) => {
              for (var t = ""; ; ) {
                var _ = HEAPU8[e++];
                if (!_) return t;
                t += String.fromCharCode(_);
              }
            }, wasmImports = { __heap_base: ___heap_base, __indirect_function_table: wasmTable, __memory_base: ___memory_base, __stack_pointer: ___stack_pointer, __table_base: ___table_base, _emscripten_get_now_is_monotonic: __emscripten_get_now_is_monotonic, abort: _abort, emscripten_get_now: _emscripten_get_now, emscripten_memcpy_js: _emscripten_memcpy_js, emscripten_resize_heap: _emscripten_resize_heap, fd_close: _fd_close, fd_seek: _fd_seek, fd_write: _fd_write, memory: wasmMemory, tree_sitter_log_callback: _tree_sitter_log_callback, tree_sitter_parse_callback: _tree_sitter_parse_callback }, wasmExports = createWasm(), ___wasm_call_ctors = () => (___wasm_call_ctors = wasmExports.__wasm_call_ctors)(), ___wasm_apply_data_relocs = () => (___wasm_apply_data_relocs = wasmExports.__wasm_apply_data_relocs)(), _malloc = Module._malloc = (e) => (_malloc = Module._malloc = wasmExports.malloc)(e), _calloc = Module._calloc = (e, t) => (_calloc = Module._calloc = wasmExports.calloc)(e, t), _realloc = Module._realloc = (e, t) => (_realloc = Module._realloc = wasmExports.realloc)(e, t), _free = Module._free = (e) => (_free = Module._free = wasmExports.free)(e), _ts_language_symbol_count = Module._ts_language_symbol_count = (e) => (_ts_language_symbol_count = Module._ts_language_symbol_count = wasmExports.ts_language_symbol_count)(e), _ts_language_state_count = Module._ts_language_state_count = (e) => (_ts_language_state_count = Module._ts_language_state_count = wasmExports.ts_language_state_count)(e), _ts_language_version = Module._ts_language_version = (e) => (_ts_language_version = Module._ts_language_version = wasmExports.ts_language_version)(e), _ts_language_field_count = Module._ts_language_field_count = (e) => (_ts_language_field_count = Module._ts_language_field_count = wasmExports.ts_language_field_count)(e), _ts_language_next_state = Module._ts_language_next_state = (e, t, _) => (_ts_language_next_state = Module._ts_language_next_state = wasmExports.ts_language_next_state)(e, t, _), _ts_language_symbol_name = Module._ts_language_symbol_name = (e, t) => (_ts_language_symbol_name = Module._ts_language_symbol_name = wasmExports.ts_language_symbol_name)(e, t), _ts_language_symbol_for_name = Module._ts_language_symbol_for_name = (e, t, _, s) => (_ts_language_symbol_for_name = Module._ts_language_symbol_for_name = wasmExports.ts_language_symbol_for_name)(e, t, _, s), _strncmp = Module._strncmp = (e, t, _) => (_strncmp = Module._strncmp = wasmExports.strncmp)(e, t, _), _ts_language_symbol_type = Module._ts_language_symbol_type = (e, t) => (_ts_language_symbol_type = Module._ts_language_symbol_type = wasmExports.ts_language_symbol_type)(e, t), _ts_language_field_name_for_id = Module._ts_language_field_name_for_id = (e, t) => (_ts_language_field_name_for_id = Module._ts_language_field_name_for_id = wasmExports.ts_language_field_name_for_id)(e, t), _ts_lookahead_iterator_new = Module._ts_lookahead_iterator_new = (e, t) => (_ts_lookahead_iterator_new = Module._ts_lookahead_iterator_new = wasmExports.ts_lookahead_iterator_new)(e, t), _ts_lookahead_iterator_delete = Module._ts_lookahead_iterator_delete = (e) => (_ts_lookahead_iterator_delete = Module._ts_lookahead_iterator_delete = wasmExports.ts_lookahead_iterator_delete)(e), _ts_lookahead_iterator_reset_state = Module._ts_lookahead_iterator_reset_state = (e, t) => (_ts_lookahead_iterator_reset_state = Module._ts_lookahead_iterator_reset_state = wasmExports.ts_lookahead_iterator_reset_state)(e, t), _ts_lookahead_iterator_reset = Module._ts_lookahead_iterator_reset = (e, t, _) => (_ts_lookahead_iterator_reset = Module._ts_lookahead_iterator_reset = wasmExports.ts_lookahead_iterator_reset)(e, t, _), _ts_lookahead_iterator_next = Module._ts_lookahead_iterator_next = (e) => (_ts_lookahead_iterator_next = Module._ts_lookahead_iterator_next = wasmExports.ts_lookahead_iterator_next)(e), _ts_lookahead_iterator_current_symbol = Module._ts_lookahead_iterator_current_symbol = (e) => (_ts_lookahead_iterator_current_symbol = Module._ts_lookahead_iterator_current_symbol = wasmExports.ts_lookahead_iterator_current_symbol)(e), _memset = Module._memset = (e, t, _) => (_memset = Module._memset = wasmExports.memset)(e, t, _), _memcpy = Module._memcpy = (e, t, _) => (_memcpy = Module._memcpy = wasmExports.memcpy)(e, t, _), _ts_parser_delete = Module._ts_parser_delete = (e) => (_ts_parser_delete = Module._ts_parser_delete = wasmExports.ts_parser_delete)(e), _ts_parser_reset = Module._ts_parser_reset = (e) => (_ts_parser_reset = Module._ts_parser_reset = wasmExports.ts_parser_reset)(e), _ts_parser_set_language = Module._ts_parser_set_language = (e, t) => (_ts_parser_set_language = Module._ts_parser_set_language = wasmExports.ts_parser_set_language)(e, t), _ts_parser_timeout_micros = Module._ts_parser_timeout_micros = (e) => (_ts_parser_timeout_micros = Module._ts_parser_timeout_micros = wasmExports.ts_parser_timeout_micros)(e), _ts_parser_set_timeout_micros = Module._ts_parser_set_timeout_micros = (e, t, _) => (_ts_parser_set_timeout_micros = Module._ts_parser_set_timeout_micros = wasmExports.ts_parser_set_timeout_micros)(e, t, _), _ts_parser_set_included_ranges = Module._ts_parser_set_included_ranges = (e, t, _) => (_ts_parser_set_included_ranges = Module._ts_parser_set_included_ranges = wasmExports.ts_parser_set_included_ranges)(e, t, _), _memmove = Module._memmove = (e, t, _) => (_memmove = Module._memmove = wasmExports.memmove)(e, t, _), _memcmp = Module._memcmp = (e, t, _) => (_memcmp = Module._memcmp = wasmExports.memcmp)(e, t, _), _ts_query_new = Module._ts_query_new = (e, t, _, s, r2) => (_ts_query_new = Module._ts_query_new = wasmExports.ts_query_new)(e, t, _, s, r2), _ts_query_delete = Module._ts_query_delete = (e) => (_ts_query_delete = Module._ts_query_delete = wasmExports.ts_query_delete)(e), _iswspace = Module._iswspace = (e) => (_iswspace = Module._iswspace = wasmExports.iswspace)(e), _iswalnum = Module._iswalnum = (e) => (_iswalnum = Module._iswalnum = wasmExports.iswalnum)(e), _ts_query_pattern_count = Module._ts_query_pattern_count = (e) => (_ts_query_pattern_count = Module._ts_query_pattern_count = wasmExports.ts_query_pattern_count)(e), _ts_query_capture_count = Module._ts_query_capture_count = (e) => (_ts_query_capture_count = Module._ts_query_capture_count = wasmExports.ts_query_capture_count)(e), _ts_query_string_count = Module._ts_query_string_count = (e) => (_ts_query_string_count = Module._ts_query_string_count = wasmExports.ts_query_string_count)(e), _ts_query_capture_name_for_id = Module._ts_query_capture_name_for_id = (e, t, _) => (_ts_query_capture_name_for_id = Module._ts_query_capture_name_for_id = wasmExports.ts_query_capture_name_for_id)(e, t, _), _ts_query_string_value_for_id = Module._ts_query_string_value_for_id = (e, t, _) => (_ts_query_string_value_for_id = Module._ts_query_string_value_for_id = wasmExports.ts_query_string_value_for_id)(e, t, _), _ts_query_predicates_for_pattern = Module._ts_query_predicates_for_pattern = (e, t, _) => (_ts_query_predicates_for_pattern = Module._ts_query_predicates_for_pattern = wasmExports.ts_query_predicates_for_pattern)(e, t, _), _ts_query_disable_capture = Module._ts_query_disable_capture = (e, t, _) => (_ts_query_disable_capture = Module._ts_query_disable_capture = wasmExports.ts_query_disable_capture)(e, t, _), _ts_tree_copy = Module._ts_tree_copy = (e) => (_ts_tree_copy = Module._ts_tree_copy = wasmExports.ts_tree_copy)(e), _ts_tree_delete = Module._ts_tree_delete = (e) => (_ts_tree_delete = Module._ts_tree_delete = wasmExports.ts_tree_delete)(e), _ts_init = Module._ts_init = () => (_ts_init = Module._ts_init = wasmExports.ts_init)(), _ts_parser_new_wasm = Module._ts_parser_new_wasm = () => (_ts_parser_new_wasm = Module._ts_parser_new_wasm = wasmExports.ts_parser_new_wasm)(), _ts_parser_enable_logger_wasm = Module._ts_parser_enable_logger_wasm = (e, t) => (_ts_parser_enable_logger_wasm = Module._ts_parser_enable_logger_wasm = wasmExports.ts_parser_enable_logger_wasm)(e, t), _ts_parser_parse_wasm = Module._ts_parser_parse_wasm = (e, t, _, s, r2) => (_ts_parser_parse_wasm = Module._ts_parser_parse_wasm = wasmExports.ts_parser_parse_wasm)(e, t, _, s, r2), _ts_parser_included_ranges_wasm = Module._ts_parser_included_ranges_wasm = (e) => (_ts_parser_included_ranges_wasm = Module._ts_parser_included_ranges_wasm = wasmExports.ts_parser_included_ranges_wasm)(e), _ts_language_type_is_named_wasm = Module._ts_language_type_is_named_wasm = (e, t) => (_ts_language_type_is_named_wasm = Module._ts_language_type_is_named_wasm = wasmExports.ts_language_type_is_named_wasm)(e, t), _ts_language_type_is_visible_wasm = Module._ts_language_type_is_visible_wasm = (e, t) => (_ts_language_type_is_visible_wasm = Module._ts_language_type_is_visible_wasm = wasmExports.ts_language_type_is_visible_wasm)(e, t), _ts_tree_root_node_wasm = Module._ts_tree_root_node_wasm = (e) => (_ts_tree_root_node_wasm = Module._ts_tree_root_node_wasm = wasmExports.ts_tree_root_node_wasm)(e), _ts_tree_root_node_with_offset_wasm = Module._ts_tree_root_node_with_offset_wasm = (e) => (_ts_tree_root_node_with_offset_wasm = Module._ts_tree_root_node_with_offset_wasm = wasmExports.ts_tree_root_node_with_offset_wasm)(e), _ts_tree_edit_wasm = Module._ts_tree_edit_wasm = (e) => (_ts_tree_edit_wasm = Module._ts_tree_edit_wasm = wasmExports.ts_tree_edit_wasm)(e), _ts_tree_included_ranges_wasm = Module._ts_tree_included_ranges_wasm = (e) => (_ts_tree_included_ranges_wasm = Module._ts_tree_included_ranges_wasm = wasmExports.ts_tree_included_ranges_wasm)(e), _ts_tree_get_changed_ranges_wasm = Module._ts_tree_get_changed_ranges_wasm = (e, t) => (_ts_tree_get_changed_ranges_wasm = Module._ts_tree_get_changed_ranges_wasm = wasmExports.ts_tree_get_changed_ranges_wasm)(e, t), _ts_tree_cursor_new_wasm = Module._ts_tree_cursor_new_wasm = (e) => (_ts_tree_cursor_new_wasm = Module._ts_tree_cursor_new_wasm = wasmExports.ts_tree_cursor_new_wasm)(e), _ts_tree_cursor_delete_wasm = Module._ts_tree_cursor_delete_wasm = (e) => (_ts_tree_cursor_delete_wasm = Module._ts_tree_cursor_delete_wasm = wasmExports.ts_tree_cursor_delete_wasm)(e), _ts_tree_cursor_reset_wasm = Module._ts_tree_cursor_reset_wasm = (e) => (_ts_tree_cursor_reset_wasm = Module._ts_tree_cursor_reset_wasm = wasmExports.ts_tree_cursor_reset_wasm)(e), _ts_tree_cursor_reset_to_wasm = Module._ts_tree_cursor_reset_to_wasm = (e, t) => (_ts_tree_cursor_reset_to_wasm = Module._ts_tree_cursor_reset_to_wasm = wasmExports.ts_tree_cursor_reset_to_wasm)(e, t), _ts_tree_cursor_goto_first_child_wasm = Module._ts_tree_cursor_goto_first_child_wasm = (e) => (_ts_tree_cursor_goto_first_child_wasm = Module._ts_tree_cursor_goto_first_child_wasm = wasmExports.ts_tree_cursor_goto_first_child_wasm)(e), _ts_tree_cursor_goto_last_child_wasm = Module._ts_tree_cursor_goto_last_child_wasm = (e) => (_ts_tree_cursor_goto_last_child_wasm = Module._ts_tree_cursor_goto_last_child_wasm = wasmExports.ts_tree_cursor_goto_last_child_wasm)(e), _ts_tree_cursor_goto_first_child_for_index_wasm = Module._ts_tree_cursor_goto_first_child_for_index_wasm = (e) => (_ts_tree_cursor_goto_first_child_for_index_wasm = Module._ts_tree_cursor_goto_first_child_for_index_wasm = wasmExports.ts_tree_cursor_goto_first_child_for_index_wasm)(e), _ts_tree_cursor_goto_first_child_for_position_wasm = Module._ts_tree_cursor_goto_first_child_for_position_wasm = (e) => (_ts_tree_cursor_goto_first_child_for_position_wasm = Module._ts_tree_cursor_goto_first_child_for_position_wasm = wasmExports.ts_tree_cursor_goto_first_child_for_position_wasm)(e), _ts_tree_cursor_goto_next_sibling_wasm = Module._ts_tree_cursor_goto_next_sibling_wasm = (e) => (_ts_tree_cursor_goto_next_sibling_wasm = Module._ts_tree_cursor_goto_next_sibling_wasm = wasmExports.ts_tree_cursor_goto_next_sibling_wasm)(e), _ts_tree_cursor_goto_previous_sibling_wasm = Module._ts_tree_cursor_goto_previous_sibling_wasm = (e) => (_ts_tree_cursor_goto_previous_sibling_wasm = Module._ts_tree_cursor_goto_previous_sibling_wasm = wasmExports.ts_tree_cursor_goto_previous_sibling_wasm)(e), _ts_tree_cursor_goto_descendant_wasm = Module._ts_tree_cursor_goto_descendant_wasm = (e, t) => (_ts_tree_cursor_goto_descendant_wasm = Module._ts_tree_cursor_goto_descendant_wasm = wasmExports.ts_tree_cursor_goto_descendant_wasm)(e, t), _ts_tree_cursor_goto_parent_wasm = Module._ts_tree_cursor_goto_parent_wasm = (e) => (_ts_tree_cursor_goto_parent_wasm = Module._ts_tree_cursor_goto_parent_wasm = wasmExports.ts_tree_cursor_goto_parent_wasm)(e), _ts_tree_cursor_current_node_type_id_wasm = Module._ts_tree_cursor_current_node_type_id_wasm = (e) => (_ts_tree_cursor_current_node_type_id_wasm = Module._ts_tree_cursor_current_node_type_id_wasm = wasmExports.ts_tree_cursor_current_node_type_id_wasm)(e), _ts_tree_cursor_current_node_state_id_wasm = Module._ts_tree_cursor_current_node_state_id_wasm = (e) => (_ts_tree_cursor_current_node_state_id_wasm = Module._ts_tree_cursor_current_node_state_id_wasm = wasmExports.ts_tree_cursor_current_node_state_id_wasm)(e), _ts_tree_cursor_current_node_is_named_wasm = Module._ts_tree_cursor_current_node_is_named_wasm = (e) => (_ts_tree_cursor_current_node_is_named_wasm = Module._ts_tree_cursor_current_node_is_named_wasm = wasmExports.ts_tree_cursor_current_node_is_named_wasm)(e), _ts_tree_cursor_current_node_is_missing_wasm = Module._ts_tree_cursor_current_node_is_missing_wasm = (e) => (_ts_tree_cursor_current_node_is_missing_wasm = Module._ts_tree_cursor_current_node_is_missing_wasm = wasmExports.ts_tree_cursor_current_node_is_missing_wasm)(e), _ts_tree_cursor_current_node_id_wasm = Module._ts_tree_cursor_current_node_id_wasm = (e) => (_ts_tree_cursor_current_node_id_wasm = Module._ts_tree_cursor_current_node_id_wasm = wasmExports.ts_tree_cursor_current_node_id_wasm)(e), _ts_tree_cursor_start_position_wasm = Module._ts_tree_cursor_start_position_wasm = (e) => (_ts_tree_cursor_start_position_wasm = Module._ts_tree_cursor_start_position_wasm = wasmExports.ts_tree_cursor_start_position_wasm)(e), _ts_tree_cursor_end_position_wasm = Module._ts_tree_cursor_end_position_wasm = (e) => (_ts_tree_cursor_end_position_wasm = Module._ts_tree_cursor_end_position_wasm = wasmExports.ts_tree_cursor_end_position_wasm)(e), _ts_tree_cursor_start_index_wasm = Module._ts_tree_cursor_start_index_wasm = (e) => (_ts_tree_cursor_start_index_wasm = Module._ts_tree_cursor_start_index_wasm = wasmExports.ts_tree_cursor_start_index_wasm)(e), _ts_tree_cursor_end_index_wasm = Module._ts_tree_cursor_end_index_wasm = (e) => (_ts_tree_cursor_end_index_wasm = Module._ts_tree_cursor_end_index_wasm = wasmExports.ts_tree_cursor_end_index_wasm)(e), _ts_tree_cursor_current_field_id_wasm = Module._ts_tree_cursor_current_field_id_wasm = (e) => (_ts_tree_cursor_current_field_id_wasm = Module._ts_tree_cursor_current_field_id_wasm = wasmExports.ts_tree_cursor_current_field_id_wasm)(e), _ts_tree_cursor_current_depth_wasm = Module._ts_tree_cursor_current_depth_wasm = (e) => (_ts_tree_cursor_current_depth_wasm = Module._ts_tree_cursor_current_depth_wasm = wasmExports.ts_tree_cursor_current_depth_wasm)(e), _ts_tree_cursor_current_descendant_index_wasm = Module._ts_tree_cursor_current_descendant_index_wasm = (e) => (_ts_tree_cursor_current_descendant_index_wasm = Module._ts_tree_cursor_current_descendant_index_wasm = wasmExports.ts_tree_cursor_current_descendant_index_wasm)(e), _ts_tree_cursor_current_node_wasm = Module._ts_tree_cursor_current_node_wasm = (e) => (_ts_tree_cursor_current_node_wasm = Module._ts_tree_cursor_current_node_wasm = wasmExports.ts_tree_cursor_current_node_wasm)(e), _ts_node_symbol_wasm = Module._ts_node_symbol_wasm = (e) => (_ts_node_symbol_wasm = Module._ts_node_symbol_wasm = wasmExports.ts_node_symbol_wasm)(e), _ts_node_field_name_for_child_wasm = Module._ts_node_field_name_for_child_wasm = (e, t) => (_ts_node_field_name_for_child_wasm = Module._ts_node_field_name_for_child_wasm = wasmExports.ts_node_field_name_for_child_wasm)(e, t), _ts_node_children_by_field_id_wasm = Module._ts_node_children_by_field_id_wasm = (e, t) => (_ts_node_children_by_field_id_wasm = Module._ts_node_children_by_field_id_wasm = wasmExports.ts_node_children_by_field_id_wasm)(e, t), _ts_node_first_child_for_byte_wasm = Module._ts_node_first_child_for_byte_wasm = (e) => (_ts_node_first_child_for_byte_wasm = Module._ts_node_first_child_for_byte_wasm = wasmExports.ts_node_first_child_for_byte_wasm)(e), _ts_node_first_named_child_for_byte_wasm = Module._ts_node_first_named_child_for_byte_wasm = (e) => (_ts_node_first_named_child_for_byte_wasm = Module._ts_node_first_named_child_for_byte_wasm = wasmExports.ts_node_first_named_child_for_byte_wasm)(e), _ts_node_grammar_symbol_wasm = Module._ts_node_grammar_symbol_wasm = (e) => (_ts_node_grammar_symbol_wasm = Module._ts_node_grammar_symbol_wasm = wasmExports.ts_node_grammar_symbol_wasm)(e), _ts_node_child_count_wasm = Module._ts_node_child_count_wasm = (e) => (_ts_node_child_count_wasm = Module._ts_node_child_count_wasm = wasmExports.ts_node_child_count_wasm)(e), _ts_node_named_child_count_wasm = Module._ts_node_named_child_count_wasm = (e) => (_ts_node_named_child_count_wasm = Module._ts_node_named_child_count_wasm = wasmExports.ts_node_named_child_count_wasm)(e), _ts_node_child_wasm = Module._ts_node_child_wasm = (e, t) => (_ts_node_child_wasm = Module._ts_node_child_wasm = wasmExports.ts_node_child_wasm)(e, t), _ts_node_named_child_wasm = Module._ts_node_named_child_wasm = (e, t) => (_ts_node_named_child_wasm = Module._ts_node_named_child_wasm = wasmExports.ts_node_named_child_wasm)(e, t), _ts_node_child_by_field_id_wasm = Module._ts_node_child_by_field_id_wasm = (e, t) => (_ts_node_child_by_field_id_wasm = Module._ts_node_child_by_field_id_wasm = wasmExports.ts_node_child_by_field_id_wasm)(e, t), _ts_node_next_sibling_wasm = Module._ts_node_next_sibling_wasm = (e) => (_ts_node_next_sibling_wasm = Module._ts_node_next_sibling_wasm = wasmExports.ts_node_next_sibling_wasm)(e), _ts_node_prev_sibling_wasm = Module._ts_node_prev_sibling_wasm = (e) => (_ts_node_prev_sibling_wasm = Module._ts_node_prev_sibling_wasm = wasmExports.ts_node_prev_sibling_wasm)(e), _ts_node_next_named_sibling_wasm = Module._ts_node_next_named_sibling_wasm = (e) => (_ts_node_next_named_sibling_wasm = Module._ts_node_next_named_sibling_wasm = wasmExports.ts_node_next_named_sibling_wasm)(e), _ts_node_prev_named_sibling_wasm = Module._ts_node_prev_named_sibling_wasm = (e) => (_ts_node_prev_named_sibling_wasm = Module._ts_node_prev_named_sibling_wasm = wasmExports.ts_node_prev_named_sibling_wasm)(e), _ts_node_descendant_count_wasm = Module._ts_node_descendant_count_wasm = (e) => (_ts_node_descendant_count_wasm = Module._ts_node_descendant_count_wasm = wasmExports.ts_node_descendant_count_wasm)(e), _ts_node_parent_wasm = Module._ts_node_parent_wasm = (e) => (_ts_node_parent_wasm = Module._ts_node_parent_wasm = wasmExports.ts_node_parent_wasm)(e), _ts_node_descendant_for_index_wasm = Module._ts_node_descendant_for_index_wasm = (e) => (_ts_node_descendant_for_index_wasm = Module._ts_node_descendant_for_index_wasm = wasmExports.ts_node_descendant_for_index_wasm)(e), _ts_node_named_descendant_for_index_wasm = Module._ts_node_named_descendant_for_index_wasm = (e) => (_ts_node_named_descendant_for_index_wasm = Module._ts_node_named_descendant_for_index_wasm = wasmExports.ts_node_named_descendant_for_index_wasm)(e), _ts_node_descendant_for_position_wasm = Module._ts_node_descendant_for_position_wasm = (e) => (_ts_node_descendant_for_position_wasm = Module._ts_node_descendant_for_position_wasm = wasmExports.ts_node_descendant_for_position_wasm)(e), _ts_node_named_descendant_for_position_wasm = Module._ts_node_named_descendant_for_position_wasm = (e) => (_ts_node_named_descendant_for_position_wasm = Module._ts_node_named_descendant_for_position_wasm = wasmExports.ts_node_named_descendant_for_position_wasm)(e), _ts_node_start_point_wasm = Module._ts_node_start_point_wasm = (e) => (_ts_node_start_point_wasm = Module._ts_node_start_point_wasm = wasmExports.ts_node_start_point_wasm)(e), _ts_node_end_point_wasm = Module._ts_node_end_point_wasm = (e) => (_ts_node_end_point_wasm = Module._ts_node_end_point_wasm = wasmExports.ts_node_end_point_wasm)(e), _ts_node_start_index_wasm = Module._ts_node_start_index_wasm = (e) => (_ts_node_start_index_wasm = Module._ts_node_start_index_wasm = wasmExports.ts_node_start_index_wasm)(e), _ts_node_end_index_wasm = Module._ts_node_end_index_wasm = (e) => (_ts_node_end_index_wasm = Module._ts_node_end_index_wasm = wasmExports.ts_node_end_index_wasm)(e), _ts_node_to_string_wasm = Module._ts_node_to_string_wasm = (e) => (_ts_node_to_string_wasm = Module._ts_node_to_string_wasm = wasmExports.ts_node_to_string_wasm)(e), _ts_node_children_wasm = Module._ts_node_children_wasm = (e) => (_ts_node_children_wasm = Module._ts_node_children_wasm = wasmExports.ts_node_children_wasm)(e), _ts_node_named_children_wasm = Module._ts_node_named_children_wasm = (e) => (_ts_node_named_children_wasm = Module._ts_node_named_children_wasm = wasmExports.ts_node_named_children_wasm)(e), _ts_node_descendants_of_type_wasm = Module._ts_node_descendants_of_type_wasm = (e, t, _, s, r2, a, o) => (_ts_node_descendants_of_type_wasm = Module._ts_node_descendants_of_type_wasm = wasmExports.ts_node_descendants_of_type_wasm)(e, t, _, s, r2, a, o), _ts_node_is_named_wasm = Module._ts_node_is_named_wasm = (e) => (_ts_node_is_named_wasm = Module._ts_node_is_named_wasm = wasmExports.ts_node_is_named_wasm)(e), _ts_node_has_changes_wasm = Module._ts_node_has_changes_wasm = (e) => (_ts_node_has_changes_wasm = Module._ts_node_has_changes_wasm = wasmExports.ts_node_has_changes_wasm)(e), _ts_node_has_error_wasm = Module._ts_node_has_error_wasm = (e) => (_ts_node_has_error_wasm = Module._ts_node_has_error_wasm = wasmExports.ts_node_has_error_wasm)(e), _ts_node_is_error_wasm = Module._ts_node_is_error_wasm = (e) => (_ts_node_is_error_wasm = Module._ts_node_is_error_wasm = wasmExports.ts_node_is_error_wasm)(e), _ts_node_is_missing_wasm = Module._ts_node_is_missing_wasm = (e) => (_ts_node_is_missing_wasm = Module._ts_node_is_missing_wasm = wasmExports.ts_node_is_missing_wasm)(e), _ts_node_is_extra_wasm = Module._ts_node_is_extra_wasm = (e) => (_ts_node_is_extra_wasm = Module._ts_node_is_extra_wasm = wasmExports.ts_node_is_extra_wasm)(e), _ts_node_parse_state_wasm = Module._ts_node_parse_state_wasm = (e) => (_ts_node_parse_state_wasm = Module._ts_node_parse_state_wasm = wasmExports.ts_node_parse_state_wasm)(e), _ts_node_next_parse_state_wasm = Module._ts_node_next_parse_state_wasm = (e) => (_ts_node_next_parse_state_wasm = Module._ts_node_next_parse_state_wasm = wasmExports.ts_node_next_parse_state_wasm)(e), _ts_query_matches_wasm = Module._ts_query_matches_wasm = (e, t, _, s, r2, a, o, n, l, d) => (_ts_query_matches_wasm = Module._ts_query_matches_wasm = wasmExports.ts_query_matches_wasm)(e, t, _, s, r2, a, o, n, l, d), _ts_query_captures_wasm = Module._ts_query_captures_wasm = (e, t, _, s, r2, a, o, n, l, d) => (_ts_query_captures_wasm = Module._ts_query_captures_wasm = wasmExports.ts_query_captures_wasm)(e, t, _, s, r2, a, o, n, l, d), _iswalpha = Module._iswalpha = (e) => (_iswalpha = Module._iswalpha = wasmExports.iswalpha)(e), _iswblank = Module._iswblank = (e) => (_iswblank = Module._iswblank = wasmExports.iswblank)(e), _iswdigit = Module._iswdigit = (e) => (_iswdigit = Module._iswdigit = wasmExports.iswdigit)(e), _iswlower = Module._iswlower = (e) => (_iswlower = Module._iswlower = wasmExports.iswlower)(e), _iswupper = Module._iswupper = (e) => (_iswupper = Module._iswupper = wasmExports.iswupper)(e), _iswxdigit = Module._iswxdigit = (e) => (_iswxdigit = Module._iswxdigit = wasmExports.iswxdigit)(e), _memchr = Module._memchr = (e, t, _) => (_memchr = Module._memchr = wasmExports.memchr)(e, t, _), _strlen = Module._strlen = (e) => (_strlen = Module._strlen = wasmExports.strlen)(e), _strcmp = Module._strcmp = (e, t) => (_strcmp = Module._strcmp = wasmExports.strcmp)(e, t), _strncat = Module._strncat = (e, t, _) => (_strncat = Module._strncat = wasmExports.strncat)(e, t, _), _strncpy = Module._strncpy = (e, t, _) => (_strncpy = Module._strncpy = wasmExports.strncpy)(e, t, _), _towlower = Module._towlower = (e) => (_towlower = Module._towlower = wasmExports.towlower)(e), _towupper = Module._towupper = (e) => (_towupper = Module._towupper = wasmExports.towupper)(e), _setThrew = (e, t) => (_setThrew = wasmExports.setThrew)(e, t), stackSave = () => (stackSave = wasmExports.stackSave)(), stackRestore = (e) => (stackRestore = wasmExports.stackRestore)(e), stackAlloc = (e) => (stackAlloc = wasmExports.stackAlloc)(e), dynCall_jiji = Module.dynCall_jiji = (e, t, _, s, r2) => (dynCall_jiji = Module.dynCall_jiji = wasmExports.dynCall_jiji)(e, t, _, s, r2), _orig$ts_parser_timeout_micros = Module._orig$ts_parser_timeout_micros = (e) => (_orig$ts_parser_timeout_micros = Module._orig$ts_parser_timeout_micros = wasmExports.orig$ts_parser_timeout_micros)(e), _orig$ts_parser_set_timeout_micros = Module._orig$ts_parser_set_timeout_micros = (e, t) => (_orig$ts_parser_set_timeout_micros = Module._orig$ts_parser_set_timeout_micros = wasmExports.orig$ts_parser_set_timeout_micros)(e, t), calledRun;
            function callMain(e = []) {
              var t = resolveGlobalSymbol("main").sym;
              if (t) {
                e.unshift(thisProgram);
                var _ = e.length, s = stackAlloc(4 * (_ + 1)), r2 = s;
                e.forEach(((e2) => {
                  HEAPU32[r2 >> 2] = stringToUTF8OnStack(e2), r2 += 4;
                })), HEAPU32[r2 >> 2] = 0;
                try {
                  var a = t(_, s);
                  return exitJS(a, true), a;
                } catch (e2) {
                  return handleException(e2);
                }
              }
            }
            function run(e = arguments_) {
              function t() {
                calledRun || (calledRun = true, Module.calledRun = true, ABORT || (initRuntime(), preMain(), Module.onRuntimeInitialized && Module.onRuntimeInitialized(), shouldRunNow && callMain(e), postRun()));
              }
              runDependencies > 0 || (preRun(), runDependencies > 0 || (Module.setStatus ? (Module.setStatus("Running..."), setTimeout((function() {
                setTimeout((function() {
                  Module.setStatus("");
                }), 1), t();
              }), 1)) : t()));
            }
            if (Module.AsciiToString = AsciiToString, Module.stringToUTF16 = stringToUTF16, dependenciesFulfilled = function e() {
              calledRun || run(), calledRun || (dependenciesFulfilled = e);
            }, Module.preInit) for ("function" == typeof Module.preInit && (Module.preInit = [Module.preInit]); Module.preInit.length > 0; ) Module.preInit.pop()();
            var shouldRunNow = true;
            Module.noInitialRun && (shouldRunNow = false), run();
            const C = Module, INTERNAL = {}, SIZE_OF_INT = 4, SIZE_OF_CURSOR = 4 * SIZE_OF_INT, SIZE_OF_NODE = 5 * SIZE_OF_INT, SIZE_OF_POINT = 2 * SIZE_OF_INT, SIZE_OF_RANGE = 2 * SIZE_OF_INT + 2 * SIZE_OF_POINT, ZERO_POINT = { row: 0, column: 0 }, QUERY_WORD_REGEX = /[\w-.]*/g, PREDICATE_STEP_TYPE_CAPTURE = 1, PREDICATE_STEP_TYPE_STRING = 2, LANGUAGE_FUNCTION_REGEX = /^_?tree_sitter_\w+/;
            let VERSION, MIN_COMPATIBLE_VERSION, TRANSFER_BUFFER, currentParseCallback, currentLogCallback;
            class ParserImpl {
              static init() {
                TRANSFER_BUFFER = C._ts_init(), VERSION = getValue(TRANSFER_BUFFER, "i32"), MIN_COMPATIBLE_VERSION = getValue(TRANSFER_BUFFER + SIZE_OF_INT, "i32");
              }
              initialize() {
                C._ts_parser_new_wasm(), this[0] = getValue(TRANSFER_BUFFER, "i32"), this[1] = getValue(TRANSFER_BUFFER + SIZE_OF_INT, "i32");
              }
              delete() {
                C._ts_parser_delete(this[0]), C._free(this[1]), this[0] = 0, this[1] = 0;
              }
              setLanguage(e) {
                let t;
                if (e) {
                  if (e.constructor !== Language) throw new Error("Argument must be a Language");
                  {
                    t = e[0];
                    const _ = C._ts_language_version(t);
                    if (_ < MIN_COMPATIBLE_VERSION || VERSION < _) throw new Error(`Incompatible language version ${_}. Compatibility range ${MIN_COMPATIBLE_VERSION} through ${VERSION}.`);
                  }
                } else t = 0, e = null;
                return this.language = e, C._ts_parser_set_language(this[0], t), this;
              }
              getLanguage() {
                return this.language;
              }
              parse(e, t, _) {
                if ("string" == typeof e) currentParseCallback = (t2, _2) => e.slice(t2);
                else {
                  if ("function" != typeof e) throw new Error("Argument must be a string or a function");
                  currentParseCallback = e;
                }
                this.logCallback ? (currentLogCallback = this.logCallback, C._ts_parser_enable_logger_wasm(this[0], 1)) : (currentLogCallback = null, C._ts_parser_enable_logger_wasm(this[0], 0));
                let s = 0, r2 = 0;
                if (_?.includedRanges) {
                  s = _.includedRanges.length, r2 = C._calloc(s, SIZE_OF_RANGE);
                  let e2 = r2;
                  for (let t2 = 0; t2 < s; t2++) marshalRange(e2, _.includedRanges[t2]), e2 += SIZE_OF_RANGE;
                }
                const a = C._ts_parser_parse_wasm(this[0], this[1], t ? t[0] : 0, r2, s);
                if (!a) throw currentParseCallback = null, currentLogCallback = null, new Error("Parsing failed");
                const o = new Tree(INTERNAL, a, this.language, currentParseCallback);
                return currentParseCallback = null, currentLogCallback = null, o;
              }
              reset() {
                C._ts_parser_reset(this[0]);
              }
              getIncludedRanges() {
                C._ts_parser_included_ranges_wasm(this[0]);
                const e = getValue(TRANSFER_BUFFER, "i32"), t = getValue(TRANSFER_BUFFER + SIZE_OF_INT, "i32"), _ = new Array(e);
                if (e > 0) {
                  let s = t;
                  for (let t2 = 0; t2 < e; t2++) _[t2] = unmarshalRange(s), s += SIZE_OF_RANGE;
                  C._free(t);
                }
                return _;
              }
              getTimeoutMicros() {
                return C._ts_parser_timeout_micros(this[0]);
              }
              setTimeoutMicros(e) {
                C._ts_parser_set_timeout_micros(this[0], e);
              }
              setLogger(e) {
                if (e) {
                  if ("function" != typeof e) throw new Error("Logger callback must be a function");
                } else e = null;
                return this.logCallback = e, this;
              }
              getLogger() {
                return this.logCallback;
              }
            }
            class Tree {
              constructor(e, t, _, s) {
                assertInternal(e), this[0] = t, this.language = _, this.textCallback = s;
              }
              copy() {
                const e = C._ts_tree_copy(this[0]);
                return new Tree(INTERNAL, e, this.language, this.textCallback);
              }
              delete() {
                C._ts_tree_delete(this[0]), this[0] = 0;
              }
              edit(e) {
                marshalEdit(e), C._ts_tree_edit_wasm(this[0]);
              }
              get rootNode() {
                return C._ts_tree_root_node_wasm(this[0]), unmarshalNode(this);
              }
              rootNodeWithOffset(e, t) {
                const _ = TRANSFER_BUFFER + SIZE_OF_NODE;
                return setValue(_, e, "i32"), marshalPoint(_ + SIZE_OF_INT, t), C._ts_tree_root_node_with_offset_wasm(this[0]), unmarshalNode(this);
              }
              getLanguage() {
                return this.language;
              }
              walk() {
                return this.rootNode.walk();
              }
              getChangedRanges(e) {
                if (e.constructor !== Tree) throw new TypeError("Argument must be a Tree");
                C._ts_tree_get_changed_ranges_wasm(this[0], e[0]);
                const t = getValue(TRANSFER_BUFFER, "i32"), _ = getValue(TRANSFER_BUFFER + SIZE_OF_INT, "i32"), s = new Array(t);
                if (t > 0) {
                  let e2 = _;
                  for (let _2 = 0; _2 < t; _2++) s[_2] = unmarshalRange(e2), e2 += SIZE_OF_RANGE;
                  C._free(_);
                }
                return s;
              }
              getIncludedRanges() {
                C._ts_tree_included_ranges_wasm(this[0]);
                const e = getValue(TRANSFER_BUFFER, "i32"), t = getValue(TRANSFER_BUFFER + SIZE_OF_INT, "i32"), _ = new Array(e);
                if (e > 0) {
                  let s = t;
                  for (let t2 = 0; t2 < e; t2++) _[t2] = unmarshalRange(s), s += SIZE_OF_RANGE;
                  C._free(t);
                }
                return _;
              }
            }
            class Node {
              constructor(e, t) {
                assertInternal(e), this.tree = t;
              }
              get typeId() {
                return marshalNode(this), C._ts_node_symbol_wasm(this.tree[0]);
              }
              get grammarId() {
                return marshalNode(this), C._ts_node_grammar_symbol_wasm(this.tree[0]);
              }
              get type() {
                return this.tree.language.types[this.typeId] || "ERROR";
              }
              get grammarType() {
                return this.tree.language.types[this.grammarId] || "ERROR";
              }
              get endPosition() {
                return marshalNode(this), C._ts_node_end_point_wasm(this.tree[0]), unmarshalPoint(TRANSFER_BUFFER);
              }
              get endIndex() {
                return marshalNode(this), C._ts_node_end_index_wasm(this.tree[0]);
              }
              get text() {
                return getText(this.tree, this.startIndex, this.endIndex);
              }
              get parseState() {
                return marshalNode(this), C._ts_node_parse_state_wasm(this.tree[0]);
              }
              get nextParseState() {
                return marshalNode(this), C._ts_node_next_parse_state_wasm(this.tree[0]);
              }
              get isNamed() {
                return marshalNode(this), 1 === C._ts_node_is_named_wasm(this.tree[0]);
              }
              get hasError() {
                return marshalNode(this), 1 === C._ts_node_has_error_wasm(this.tree[0]);
              }
              get hasChanges() {
                return marshalNode(this), 1 === C._ts_node_has_changes_wasm(this.tree[0]);
              }
              get isError() {
                return marshalNode(this), 1 === C._ts_node_is_error_wasm(this.tree[0]);
              }
              get isMissing() {
                return marshalNode(this), 1 === C._ts_node_is_missing_wasm(this.tree[0]);
              }
              get isExtra() {
                return marshalNode(this), 1 === C._ts_node_is_extra_wasm(this.tree[0]);
              }
              equals(e) {
                return this.id === e.id;
              }
              child(e) {
                return marshalNode(this), C._ts_node_child_wasm(this.tree[0], e), unmarshalNode(this.tree);
              }
              namedChild(e) {
                return marshalNode(this), C._ts_node_named_child_wasm(this.tree[0], e), unmarshalNode(this.tree);
              }
              childForFieldId(e) {
                return marshalNode(this), C._ts_node_child_by_field_id_wasm(this.tree[0], e), unmarshalNode(this.tree);
              }
              childForFieldName(e) {
                const t = this.tree.language.fields.indexOf(e);
                return -1 !== t ? this.childForFieldId(t) : null;
              }
              fieldNameForChild(e) {
                marshalNode(this);
                const t = C._ts_node_field_name_for_child_wasm(this.tree[0], e);
                if (!t) return null;
                return AsciiToString(t);
              }
              childrenForFieldName(e) {
                const t = this.tree.language.fields.indexOf(e);
                return -1 !== t && 0 !== t ? this.childrenForFieldId(t) : [];
              }
              childrenForFieldId(e) {
                marshalNode(this), C._ts_node_children_by_field_id_wasm(this.tree[0], e);
                const t = getValue(TRANSFER_BUFFER, "i32"), _ = getValue(TRANSFER_BUFFER + SIZE_OF_INT, "i32"), s = new Array(t);
                if (t > 0) {
                  let e2 = _;
                  for (let _2 = 0; _2 < t; _2++) s[_2] = unmarshalNode(this.tree, e2), e2 += SIZE_OF_NODE;
                  C._free(_);
                }
                return s;
              }
              firstChildForIndex(e) {
                marshalNode(this);
                return setValue(TRANSFER_BUFFER + SIZE_OF_NODE, e, "i32"), C._ts_node_first_child_for_byte_wasm(this.tree[0]), unmarshalNode(this.tree);
              }
              firstNamedChildForIndex(e) {
                marshalNode(this);
                return setValue(TRANSFER_BUFFER + SIZE_OF_NODE, e, "i32"), C._ts_node_first_named_child_for_byte_wasm(this.tree[0]), unmarshalNode(this.tree);
              }
              get childCount() {
                return marshalNode(this), C._ts_node_child_count_wasm(this.tree[0]);
              }
              get namedChildCount() {
                return marshalNode(this), C._ts_node_named_child_count_wasm(this.tree[0]);
              }
              get firstChild() {
                return this.child(0);
              }
              get firstNamedChild() {
                return this.namedChild(0);
              }
              get lastChild() {
                return this.child(this.childCount - 1);
              }
              get lastNamedChild() {
                return this.namedChild(this.namedChildCount - 1);
              }
              get children() {
                if (!this._children) {
                  marshalNode(this), C._ts_node_children_wasm(this.tree[0]);
                  const e = getValue(TRANSFER_BUFFER, "i32"), t = getValue(TRANSFER_BUFFER + SIZE_OF_INT, "i32");
                  if (this._children = new Array(e), e > 0) {
                    let _ = t;
                    for (let t2 = 0; t2 < e; t2++) this._children[t2] = unmarshalNode(this.tree, _), _ += SIZE_OF_NODE;
                    C._free(t);
                  }
                }
                return this._children;
              }
              get namedChildren() {
                if (!this._namedChildren) {
                  marshalNode(this), C._ts_node_named_children_wasm(this.tree[0]);
                  const e = getValue(TRANSFER_BUFFER, "i32"), t = getValue(TRANSFER_BUFFER + SIZE_OF_INT, "i32");
                  if (this._namedChildren = new Array(e), e > 0) {
                    let _ = t;
                    for (let t2 = 0; t2 < e; t2++) this._namedChildren[t2] = unmarshalNode(this.tree, _), _ += SIZE_OF_NODE;
                    C._free(t);
                  }
                }
                return this._namedChildren;
              }
              descendantsOfType(e, t, _) {
                Array.isArray(e) || (e = [e]), t || (t = ZERO_POINT), _ || (_ = ZERO_POINT);
                const s = [], r2 = this.tree.language.types;
                for (let t2 = 0, _2 = r2.length; t2 < _2; t2++) e.includes(r2[t2]) && s.push(t2);
                const a = C._malloc(SIZE_OF_INT * s.length);
                for (let e2 = 0, t2 = s.length; e2 < t2; e2++) setValue(a + e2 * SIZE_OF_INT, s[e2], "i32");
                marshalNode(this), C._ts_node_descendants_of_type_wasm(this.tree[0], a, s.length, t.row, t.column, _.row, _.column);
                const o = getValue(TRANSFER_BUFFER, "i32"), n = getValue(TRANSFER_BUFFER + SIZE_OF_INT, "i32"), l = new Array(o);
                if (o > 0) {
                  let e2 = n;
                  for (let t2 = 0; t2 < o; t2++) l[t2] = unmarshalNode(this.tree, e2), e2 += SIZE_OF_NODE;
                }
                return C._free(n), C._free(a), l;
              }
              get nextSibling() {
                return marshalNode(this), C._ts_node_next_sibling_wasm(this.tree[0]), unmarshalNode(this.tree);
              }
              get previousSibling() {
                return marshalNode(this), C._ts_node_prev_sibling_wasm(this.tree[0]), unmarshalNode(this.tree);
              }
              get nextNamedSibling() {
                return marshalNode(this), C._ts_node_next_named_sibling_wasm(this.tree[0]), unmarshalNode(this.tree);
              }
              get previousNamedSibling() {
                return marshalNode(this), C._ts_node_prev_named_sibling_wasm(this.tree[0]), unmarshalNode(this.tree);
              }
              get descendantCount() {
                return marshalNode(this), C._ts_node_descendant_count_wasm(this.tree[0]);
              }
              get parent() {
                return marshalNode(this), C._ts_node_parent_wasm(this.tree[0]), unmarshalNode(this.tree);
              }
              descendantForIndex(e, t = e) {
                if ("number" != typeof e || "number" != typeof t) throw new Error("Arguments must be numbers");
                marshalNode(this);
                const _ = TRANSFER_BUFFER + SIZE_OF_NODE;
                return setValue(_, e, "i32"), setValue(_ + SIZE_OF_INT, t, "i32"), C._ts_node_descendant_for_index_wasm(this.tree[0]), unmarshalNode(this.tree);
              }
              namedDescendantForIndex(e, t = e) {
                if ("number" != typeof e || "number" != typeof t) throw new Error("Arguments must be numbers");
                marshalNode(this);
                const _ = TRANSFER_BUFFER + SIZE_OF_NODE;
                return setValue(_, e, "i32"), setValue(_ + SIZE_OF_INT, t, "i32"), C._ts_node_named_descendant_for_index_wasm(this.tree[0]), unmarshalNode(this.tree);
              }
              descendantForPosition(e, t = e) {
                if (!isPoint(e) || !isPoint(t)) throw new Error("Arguments must be {row, column} objects");
                marshalNode(this);
                const _ = TRANSFER_BUFFER + SIZE_OF_NODE;
                return marshalPoint(_, e), marshalPoint(_ + SIZE_OF_POINT, t), C._ts_node_descendant_for_position_wasm(this.tree[0]), unmarshalNode(this.tree);
              }
              namedDescendantForPosition(e, t = e) {
                if (!isPoint(e) || !isPoint(t)) throw new Error("Arguments must be {row, column} objects");
                marshalNode(this);
                const _ = TRANSFER_BUFFER + SIZE_OF_NODE;
                return marshalPoint(_, e), marshalPoint(_ + SIZE_OF_POINT, t), C._ts_node_named_descendant_for_position_wasm(this.tree[0]), unmarshalNode(this.tree);
              }
              walk() {
                return marshalNode(this), C._ts_tree_cursor_new_wasm(this.tree[0]), new TreeCursor(INTERNAL, this.tree);
              }
              toString() {
                marshalNode(this);
                const e = C._ts_node_to_string_wasm(this.tree[0]), t = AsciiToString(e);
                return C._free(e), t;
              }
            }
            class TreeCursor {
              constructor(e, t) {
                assertInternal(e), this.tree = t, unmarshalTreeCursor(this);
              }
              delete() {
                marshalTreeCursor(this), C._ts_tree_cursor_delete_wasm(this.tree[0]), this[0] = this[1] = this[2] = 0;
              }
              reset(e) {
                marshalNode(e), marshalTreeCursor(this, TRANSFER_BUFFER + SIZE_OF_NODE), C._ts_tree_cursor_reset_wasm(this.tree[0]), unmarshalTreeCursor(this);
              }
              resetTo(e) {
                marshalTreeCursor(this, TRANSFER_BUFFER), marshalTreeCursor(e, TRANSFER_BUFFER + SIZE_OF_CURSOR), C._ts_tree_cursor_reset_to_wasm(this.tree[0], e.tree[0]), unmarshalTreeCursor(this);
              }
              get nodeType() {
                return this.tree.language.types[this.nodeTypeId] || "ERROR";
              }
              get nodeTypeId() {
                return marshalTreeCursor(this), C._ts_tree_cursor_current_node_type_id_wasm(this.tree[0]);
              }
              get nodeStateId() {
                return marshalTreeCursor(this), C._ts_tree_cursor_current_node_state_id_wasm(this.tree[0]);
              }
              get nodeId() {
                return marshalTreeCursor(this), C._ts_tree_cursor_current_node_id_wasm(this.tree[0]);
              }
              get nodeIsNamed() {
                return marshalTreeCursor(this), 1 === C._ts_tree_cursor_current_node_is_named_wasm(this.tree[0]);
              }
              get nodeIsMissing() {
                return marshalTreeCursor(this), 1 === C._ts_tree_cursor_current_node_is_missing_wasm(this.tree[0]);
              }
              get nodeText() {
                marshalTreeCursor(this);
                const e = C._ts_tree_cursor_start_index_wasm(this.tree[0]), t = C._ts_tree_cursor_end_index_wasm(this.tree[0]);
                return getText(this.tree, e, t);
              }
              get startPosition() {
                return marshalTreeCursor(this), C._ts_tree_cursor_start_position_wasm(this.tree[0]), unmarshalPoint(TRANSFER_BUFFER);
              }
              get endPosition() {
                return marshalTreeCursor(this), C._ts_tree_cursor_end_position_wasm(this.tree[0]), unmarshalPoint(TRANSFER_BUFFER);
              }
              get startIndex() {
                return marshalTreeCursor(this), C._ts_tree_cursor_start_index_wasm(this.tree[0]);
              }
              get endIndex() {
                return marshalTreeCursor(this), C._ts_tree_cursor_end_index_wasm(this.tree[0]);
              }
              get currentNode() {
                return marshalTreeCursor(this), C._ts_tree_cursor_current_node_wasm(this.tree[0]), unmarshalNode(this.tree);
              }
              get currentFieldId() {
                return marshalTreeCursor(this), C._ts_tree_cursor_current_field_id_wasm(this.tree[0]);
              }
              get currentFieldName() {
                return this.tree.language.fields[this.currentFieldId];
              }
              get currentDepth() {
                return marshalTreeCursor(this), C._ts_tree_cursor_current_depth_wasm(this.tree[0]);
              }
              get currentDescendantIndex() {
                return marshalTreeCursor(this), C._ts_tree_cursor_current_descendant_index_wasm(this.tree[0]);
              }
              gotoFirstChild() {
                marshalTreeCursor(this);
                const e = C._ts_tree_cursor_goto_first_child_wasm(this.tree[0]);
                return unmarshalTreeCursor(this), 1 === e;
              }
              gotoLastChild() {
                marshalTreeCursor(this);
                const e = C._ts_tree_cursor_goto_last_child_wasm(this.tree[0]);
                return unmarshalTreeCursor(this), 1 === e;
              }
              gotoFirstChildForIndex(e) {
                marshalTreeCursor(this), setValue(TRANSFER_BUFFER + SIZE_OF_CURSOR, e, "i32");
                const t = C._ts_tree_cursor_goto_first_child_for_index_wasm(this.tree[0]);
                return unmarshalTreeCursor(this), 1 === t;
              }
              gotoFirstChildForPosition(e) {
                marshalTreeCursor(this), marshalPoint(TRANSFER_BUFFER + SIZE_OF_CURSOR, e);
                const t = C._ts_tree_cursor_goto_first_child_for_position_wasm(this.tree[0]);
                return unmarshalTreeCursor(this), 1 === t;
              }
              gotoNextSibling() {
                marshalTreeCursor(this);
                const e = C._ts_tree_cursor_goto_next_sibling_wasm(this.tree[0]);
                return unmarshalTreeCursor(this), 1 === e;
              }
              gotoPreviousSibling() {
                marshalTreeCursor(this);
                const e = C._ts_tree_cursor_goto_previous_sibling_wasm(this.tree[0]);
                return unmarshalTreeCursor(this), 1 === e;
              }
              gotoDescendant(e) {
                marshalTreeCursor(this), C._ts_tree_cursor_goto_descendant_wasm(this.tree[0], e), unmarshalTreeCursor(this);
              }
              gotoParent() {
                marshalTreeCursor(this);
                const e = C._ts_tree_cursor_goto_parent_wasm(this.tree[0]);
                return unmarshalTreeCursor(this), 1 === e;
              }
            }
            class Language {
              constructor(e, t) {
                assertInternal(e), this[0] = t, this.types = new Array(C._ts_language_symbol_count(this[0]));
                for (let e2 = 0, t2 = this.types.length; e2 < t2; e2++) C._ts_language_symbol_type(this[0], e2) < 2 && (this.types[e2] = UTF8ToString(C._ts_language_symbol_name(this[0], e2)));
                this.fields = new Array(C._ts_language_field_count(this[0]) + 1);
                for (let e2 = 0, t2 = this.fields.length; e2 < t2; e2++) {
                  const t3 = C._ts_language_field_name_for_id(this[0], e2);
                  this.fields[e2] = 0 !== t3 ? UTF8ToString(t3) : null;
                }
              }
              get version() {
                return C._ts_language_version(this[0]);
              }
              get fieldCount() {
                return this.fields.length - 1;
              }
              get stateCount() {
                return C._ts_language_state_count(this[0]);
              }
              fieldIdForName(e) {
                const t = this.fields.indexOf(e);
                return -1 !== t ? t : null;
              }
              fieldNameForId(e) {
                return this.fields[e] || null;
              }
              idForNodeType(e, t) {
                const _ = lengthBytesUTF8(e), s = C._malloc(_ + 1);
                stringToUTF8(e, s, _ + 1);
                const r2 = C._ts_language_symbol_for_name(this[0], s, _, t);
                return C._free(s), r2 || null;
              }
              get nodeTypeCount() {
                return C._ts_language_symbol_count(this[0]);
              }
              nodeTypeForId(e) {
                const t = C._ts_language_symbol_name(this[0], e);
                return t ? UTF8ToString(t) : null;
              }
              nodeTypeIsNamed(e) {
                return !!C._ts_language_type_is_named_wasm(this[0], e);
              }
              nodeTypeIsVisible(e) {
                return !!C._ts_language_type_is_visible_wasm(this[0], e);
              }
              nextState(e, t) {
                return C._ts_language_next_state(this[0], e, t);
              }
              lookaheadIterator(e) {
                const t = C._ts_lookahead_iterator_new(this[0], e);
                return t ? new LookaheadIterable(INTERNAL, t, this) : null;
              }
              query(e) {
                const t = lengthBytesUTF8(e), _ = C._malloc(t + 1);
                stringToUTF8(e, _, t + 1);
                const s = C._ts_query_new(this[0], _, t, TRANSFER_BUFFER, TRANSFER_BUFFER + SIZE_OF_INT);
                if (!s) {
                  const t2 = getValue(TRANSFER_BUFFER + SIZE_OF_INT, "i32"), s2 = getValue(TRANSFER_BUFFER, "i32"), r3 = UTF8ToString(_, s2).length, a2 = e.substr(r3, 100).split("\n")[0];
                  let o2, n2 = a2.match(QUERY_WORD_REGEX)[0];
                  switch (t2) {
                    case 2:
                      o2 = new RangeError(`Bad node name '${n2}'`);
                      break;
                    case 3:
                      o2 = new RangeError(`Bad field name '${n2}'`);
                      break;
                    case 4:
                      o2 = new RangeError(`Bad capture name @${n2}`);
                      break;
                    case 5:
                      o2 = new TypeError(`Bad pattern structure at offset ${r3}: '${a2}'...`), n2 = "";
                      break;
                    default:
                      o2 = new SyntaxError(`Bad syntax at offset ${r3}: '${a2}'...`), n2 = "";
                  }
                  throw o2.index = r3, o2.length = n2.length, C._free(_), o2;
                }
                const r2 = C._ts_query_string_count(s), a = C._ts_query_capture_count(s), o = C._ts_query_pattern_count(s), n = new Array(a), l = new Array(r2);
                for (let e2 = 0; e2 < a; e2++) {
                  const t2 = C._ts_query_capture_name_for_id(s, e2, TRANSFER_BUFFER), _2 = getValue(TRANSFER_BUFFER, "i32");
                  n[e2] = UTF8ToString(t2, _2);
                }
                for (let e2 = 0; e2 < r2; e2++) {
                  const t2 = C._ts_query_string_value_for_id(s, e2, TRANSFER_BUFFER), _2 = getValue(TRANSFER_BUFFER, "i32");
                  l[e2] = UTF8ToString(t2, _2);
                }
                const d = new Array(o), u = new Array(o), m = new Array(o), c = new Array(o), w = new Array(o);
                for (let e2 = 0; e2 < o; e2++) {
                  const t2 = C._ts_query_predicates_for_pattern(s, e2, TRANSFER_BUFFER), _2 = getValue(TRANSFER_BUFFER, "i32");
                  c[e2] = [], w[e2] = [];
                  const r3 = [];
                  let a2 = t2;
                  for (let t3 = 0; t3 < _2; t3++) {
                    const t4 = getValue(a2, "i32");
                    a2 += SIZE_OF_INT;
                    const _3 = getValue(a2, "i32");
                    if (a2 += SIZE_OF_INT, t4 === PREDICATE_STEP_TYPE_CAPTURE) r3.push({ type: "capture", name: n[_3] });
                    else if (t4 === PREDICATE_STEP_TYPE_STRING) r3.push({ type: "string", value: l[_3] });
                    else if (r3.length > 0) {
                      if ("string" !== r3[0].type) throw new Error("Predicates must begin with a literal value");
                      const t5 = r3[0].value;
                      let _4, s2 = true, a3 = true;
                      switch (t5) {
                        case "any-not-eq?":
                        case "not-eq?":
                          s2 = false;
                        case "any-eq?":
                        case "eq?":
                          if (3 !== r3.length) throw new Error(`Wrong number of arguments to \`#${t5}\` predicate. Expected 2, got ${r3.length - 1}`);
                          if ("capture" !== r3[1].type) throw new Error(`First argument of \`#${t5}\` predicate must be a capture. Got "${r3[1].value}"`);
                          if (a3 = !t5.startsWith("any-"), "capture" === r3[2].type) {
                            const t6 = r3[1].name, _5 = r3[2].name;
                            w[e2].push(((e3) => {
                              const r4 = [], o3 = [];
                              for (const s3 of e3) s3.name === t6 && r4.push(s3.node), s3.name === _5 && o3.push(s3.node);
                              const n3 = (e4, t7, _6) => _6 ? e4.text === t7.text : e4.text !== t7.text;
                              return a3 ? r4.every(((e4) => o3.some(((t7) => n3(e4, t7, s2))))) : r4.some(((e4) => o3.some(((t7) => n3(e4, t7, s2)))));
                            }));
                          } else {
                            _4 = r3[1].name;
                            const t6 = r3[2].value, o3 = (e3) => e3.text === t6, n3 = (e3) => e3.text !== t6;
                            w[e2].push(((e3) => {
                              const t7 = [];
                              for (const s3 of e3) s3.name === _4 && t7.push(s3.node);
                              const r4 = s2 ? o3 : n3;
                              return a3 ? t7.every(r4) : t7.some(r4);
                            }));
                          }
                          break;
                        case "any-not-match?":
                        case "not-match?":
                          s2 = false;
                        case "any-match?":
                        case "match?":
                          if (3 !== r3.length) throw new Error(`Wrong number of arguments to \`#${t5}\` predicate. Expected 2, got ${r3.length - 1}.`);
                          if ("capture" !== r3[1].type) throw new Error(`First argument of \`#${t5}\` predicate must be a capture. Got "${r3[1].value}".`);
                          if ("string" !== r3[2].type) throw new Error(`Second argument of \`#${t5}\` predicate must be a string. Got @${r3[2].value}.`);
                          _4 = r3[1].name;
                          const o2 = new RegExp(r3[2].value);
                          a3 = !t5.startsWith("any-"), w[e2].push(((e3) => {
                            const t6 = [];
                            for (const s3 of e3) s3.name === _4 && t6.push(s3.node.text);
                            const r4 = (e4, t7) => t7 ? o2.test(e4) : !o2.test(e4);
                            return 0 === t6.length ? !s2 : a3 ? t6.every(((e4) => r4(e4, s2))) : t6.some(((e4) => r4(e4, s2)));
                          }));
                          break;
                        case "set!":
                          if (r3.length < 2 || r3.length > 3) throw new Error(`Wrong number of arguments to \`#set!\` predicate. Expected 1 or 2. Got ${r3.length - 1}.`);
                          if (r3.some(((e3) => "string" !== e3.type))) throw new Error('Arguments to `#set!` predicate must be a strings.".');
                          d[e2] || (d[e2] = {}), d[e2][r3[1].value] = r3[2] ? r3[2].value : null;
                          break;
                        case "is?":
                        case "is-not?":
                          if (r3.length < 2 || r3.length > 3) throw new Error(`Wrong number of arguments to \`#${t5}\` predicate. Expected 1 or 2. Got ${r3.length - 1}.`);
                          if (r3.some(((e3) => "string" !== e3.type))) throw new Error(`Arguments to \`#${t5}\` predicate must be a strings.".`);
                          const n2 = "is?" === t5 ? u : m;
                          n2[e2] || (n2[e2] = {}), n2[e2][r3[1].value] = r3[2] ? r3[2].value : null;
                          break;
                        case "not-any-of?":
                          s2 = false;
                        case "any-of?":
                          if (r3.length < 2) throw new Error(`Wrong number of arguments to \`#${t5}\` predicate. Expected at least 1. Got ${r3.length - 1}.`);
                          if ("capture" !== r3[1].type) throw new Error(`First argument of \`#${t5}\` predicate must be a capture. Got "${r3[1].value}".`);
                          for (let e3 = 2; e3 < r3.length; e3++) if ("string" !== r3[e3].type) throw new Error(`Arguments to \`#${t5}\` predicate must be a strings.".`);
                          _4 = r3[1].name;
                          const l2 = r3.slice(2).map(((e3) => e3.value));
                          w[e2].push(((e3) => {
                            const t6 = [];
                            for (const s3 of e3) s3.name === _4 && t6.push(s3.node.text);
                            return 0 === t6.length ? !s2 : t6.every(((e4) => l2.includes(e4))) === s2;
                          }));
                          break;
                        default:
                          c[e2].push({ operator: t5, operands: r3.slice(1) });
                      }
                      r3.length = 0;
                    }
                  }
                  Object.freeze(d[e2]), Object.freeze(u[e2]), Object.freeze(m[e2]);
                }
                return C._free(_), new Query(INTERNAL, s, n, w, c, Object.freeze(d), Object.freeze(u), Object.freeze(m));
              }
              static load(e) {
                let t;
                if (e instanceof Uint8Array) t = Promise.resolve(e);
                else {
                  const _ = e;
                  if ("undefined" != typeof process && process.versions && process.versions.node) {
                    const e2 = __require("fs");
                    t = Promise.resolve(e2.readFileSync(_));
                  } else t = fetch(_).then(((e2) => e2.arrayBuffer().then(((t2) => {
                    if (e2.ok) return new Uint8Array(t2);
                    {
                      const _2 = new TextDecoder("utf-8").decode(t2);
                      throw new Error(`Language.load failed with status ${e2.status}.

${_2}`);
                    }
                  }))));
                }
                return t.then(((e2) => loadWebAssemblyModule(e2, { loadAsync: true }))).then(((e2) => {
                  const t2 = Object.keys(e2), _ = t2.find(((e3) => LANGUAGE_FUNCTION_REGEX.test(e3) && !e3.includes("external_scanner_")));
                  _ || console.log(`Couldn't find language function in WASM file. Symbols:
${JSON.stringify(t2, null, 2)}`);
                  const s = e2[_]();
                  return new Language(INTERNAL, s);
                }));
              }
            }
            class LookaheadIterable {
              constructor(e, t, _) {
                assertInternal(e), this[0] = t, this.language = _;
              }
              get currentTypeId() {
                return C._ts_lookahead_iterator_current_symbol(this[0]);
              }
              get currentType() {
                return this.language.types[this.currentTypeId] || "ERROR";
              }
              delete() {
                C._ts_lookahead_iterator_delete(this[0]), this[0] = 0;
              }
              resetState(e) {
                return C._ts_lookahead_iterator_reset_state(this[0], e);
              }
              reset(e, t) {
                return !!C._ts_lookahead_iterator_reset(this[0], e[0], t) && (this.language = e, true);
              }
              [Symbol.iterator]() {
                const e = this;
                return { next: () => C._ts_lookahead_iterator_next(e[0]) ? { done: false, value: e.currentType } : { done: true, value: "" } };
              }
            }
            class Query {
              constructor(e, t, _, s, r2, a, o, n) {
                assertInternal(e), this[0] = t, this.captureNames = _, this.textPredicates = s, this.predicates = r2, this.setProperties = a, this.assertedProperties = o, this.refutedProperties = n, this.exceededMatchLimit = false;
              }
              delete() {
                C._ts_query_delete(this[0]), this[0] = 0;
              }
              matches(e, { startPosition: t = ZERO_POINT, endPosition: _ = ZERO_POINT, startIndex: s = 0, endIndex: r2 = 0, matchLimit: a = 4294967295, maxStartDepth: o = 4294967295 } = {}) {
                if ("number" != typeof a) throw new Error("Arguments must be numbers");
                marshalNode(e), C._ts_query_matches_wasm(this[0], e.tree[0], t.row, t.column, _.row, _.column, s, r2, a, o);
                const n = getValue(TRANSFER_BUFFER, "i32"), l = getValue(TRANSFER_BUFFER + SIZE_OF_INT, "i32"), d = getValue(TRANSFER_BUFFER + 2 * SIZE_OF_INT, "i32"), u = new Array(n);
                this.exceededMatchLimit = Boolean(d);
                let m = 0, c = l;
                for (let t2 = 0; t2 < n; t2++) {
                  const t3 = getValue(c, "i32");
                  c += SIZE_OF_INT;
                  const _2 = getValue(c, "i32");
                  c += SIZE_OF_INT;
                  const s2 = new Array(_2);
                  if (c = unmarshalCaptures(this, e.tree, c, s2), this.textPredicates[t3].every(((e2) => e2(s2)))) {
                    u[m] = { pattern: t3, captures: s2 };
                    const e2 = this.setProperties[t3];
                    e2 && (u[m].setProperties = e2);
                    const _3 = this.assertedProperties[t3];
                    _3 && (u[m].assertedProperties = _3);
                    const r3 = this.refutedProperties[t3];
                    r3 && (u[m].refutedProperties = r3), m++;
                  }
                }
                return u.length = m, C._free(l), u;
              }
              captures(e, { startPosition: t = ZERO_POINT, endPosition: _ = ZERO_POINT, startIndex: s = 0, endIndex: r2 = 0, matchLimit: a = 4294967295, maxStartDepth: o = 4294967295 } = {}) {
                if ("number" != typeof a) throw new Error("Arguments must be numbers");
                marshalNode(e), C._ts_query_captures_wasm(this[0], e.tree[0], t.row, t.column, _.row, _.column, s, r2, a, o);
                const n = getValue(TRANSFER_BUFFER, "i32"), l = getValue(TRANSFER_BUFFER + SIZE_OF_INT, "i32"), d = getValue(TRANSFER_BUFFER + 2 * SIZE_OF_INT, "i32"), u = [];
                this.exceededMatchLimit = Boolean(d);
                const m = [];
                let c = l;
                for (let t2 = 0; t2 < n; t2++) {
                  const t3 = getValue(c, "i32");
                  c += SIZE_OF_INT;
                  const _2 = getValue(c, "i32");
                  c += SIZE_OF_INT;
                  const s2 = getValue(c, "i32");
                  if (c += SIZE_OF_INT, m.length = _2, c = unmarshalCaptures(this, e.tree, c, m), this.textPredicates[t3].every(((e2) => e2(m)))) {
                    const e2 = m[s2], _3 = this.setProperties[t3];
                    _3 && (e2.setProperties = _3);
                    const r3 = this.assertedProperties[t3];
                    r3 && (e2.assertedProperties = r3);
                    const a2 = this.refutedProperties[t3];
                    a2 && (e2.refutedProperties = a2), u.push(e2);
                  }
                }
                return C._free(l), u;
              }
              predicatesForPattern(e) {
                return this.predicates[e];
              }
              disableCapture(e) {
                const t = lengthBytesUTF8(e), _ = C._malloc(t + 1);
                stringToUTF8(e, _, t + 1), C._ts_query_disable_capture(this[0], _, t), C._free(_);
              }
              didExceedMatchLimit() {
                return this.exceededMatchLimit;
              }
            }
            function getText(e, t, _) {
              const s = _ - t;
              let r2 = e.textCallback(t, null, _);
              for (t += r2.length; t < _; ) {
                const s2 = e.textCallback(t, null, _);
                if (!(s2 && s2.length > 0)) break;
                t += s2.length, r2 += s2;
              }
              return t > _ && (r2 = r2.slice(0, s)), r2;
            }
            function unmarshalCaptures(e, t, _, s) {
              for (let r2 = 0, a = s.length; r2 < a; r2++) {
                const a2 = getValue(_, "i32"), o = unmarshalNode(t, _ += SIZE_OF_INT);
                _ += SIZE_OF_NODE, s[r2] = { name: e.captureNames[a2], node: o };
              }
              return _;
            }
            function assertInternal(e) {
              if (e !== INTERNAL) throw new Error("Illegal constructor");
            }
            function isPoint(e) {
              return e && "number" == typeof e.row && "number" == typeof e.column;
            }
            function marshalNode(e) {
              let t = TRANSFER_BUFFER;
              setValue(t, e.id, "i32"), t += SIZE_OF_INT, setValue(t, e.startIndex, "i32"), t += SIZE_OF_INT, setValue(t, e.startPosition.row, "i32"), t += SIZE_OF_INT, setValue(t, e.startPosition.column, "i32"), t += SIZE_OF_INT, setValue(t, e[0], "i32");
            }
            function unmarshalNode(e, t = TRANSFER_BUFFER) {
              const _ = getValue(t, "i32");
              if (0 === _) return null;
              const s = getValue(t += SIZE_OF_INT, "i32"), r2 = getValue(t += SIZE_OF_INT, "i32"), a = getValue(t += SIZE_OF_INT, "i32"), o = getValue(t += SIZE_OF_INT, "i32"), n = new Node(INTERNAL, e);
              return n.id = _, n.startIndex = s, n.startPosition = { row: r2, column: a }, n[0] = o, n;
            }
            function marshalTreeCursor(e, t = TRANSFER_BUFFER) {
              setValue(t + 0 * SIZE_OF_INT, e[0], "i32"), setValue(t + 1 * SIZE_OF_INT, e[1], "i32"), setValue(t + 2 * SIZE_OF_INT, e[2], "i32"), setValue(t + 3 * SIZE_OF_INT, e[3], "i32");
            }
            function unmarshalTreeCursor(e) {
              e[0] = getValue(TRANSFER_BUFFER + 0 * SIZE_OF_INT, "i32"), e[1] = getValue(TRANSFER_BUFFER + 1 * SIZE_OF_INT, "i32"), e[2] = getValue(TRANSFER_BUFFER + 2 * SIZE_OF_INT, "i32"), e[3] = getValue(TRANSFER_BUFFER + 3 * SIZE_OF_INT, "i32");
            }
            function marshalPoint(e, t) {
              setValue(e, t.row, "i32"), setValue(e + SIZE_OF_INT, t.column, "i32");
            }
            function unmarshalPoint(e) {
              return { row: getValue(e, "i32") >>> 0, column: getValue(e + SIZE_OF_INT, "i32") >>> 0 };
            }
            function marshalRange(e, t) {
              marshalPoint(e, t.startPosition), marshalPoint(e += SIZE_OF_POINT, t.endPosition), setValue(e += SIZE_OF_POINT, t.startIndex, "i32"), setValue(e += SIZE_OF_INT, t.endIndex, "i32"), e += SIZE_OF_INT;
            }
            function unmarshalRange(e) {
              const t = {};
              return t.startPosition = unmarshalPoint(e), e += SIZE_OF_POINT, t.endPosition = unmarshalPoint(e), e += SIZE_OF_POINT, t.startIndex = getValue(e, "i32") >>> 0, e += SIZE_OF_INT, t.endIndex = getValue(e, "i32") >>> 0, t;
            }
            function marshalEdit(e) {
              let t = TRANSFER_BUFFER;
              marshalPoint(t, e.startPosition), t += SIZE_OF_POINT, marshalPoint(t, e.oldEndPosition), t += SIZE_OF_POINT, marshalPoint(t, e.newEndPosition), t += SIZE_OF_POINT, setValue(t, e.startIndex, "i32"), t += SIZE_OF_INT, setValue(t, e.oldEndIndex, "i32"), t += SIZE_OF_INT, setValue(t, e.newEndIndex, "i32"), t += SIZE_OF_INT;
            }
            for (const e of Object.getOwnPropertyNames(ParserImpl.prototype)) Object.defineProperty(Parser.prototype, e, { value: ParserImpl.prototype[e], enumerable: false, writable: false });
            Parser.Language = Language, Module.onRuntimeInitialized = () => {
              ParserImpl.init(), resolveInitPromise();
            };
          })));
        }
      }
      return Parser;
    })();
    "object" == typeof exports && (module.exports = TreeSitter);
  }
});

// ../../node_modules/picomatch/lib/constants.js
var require_constants = __commonJS({
  "../../node_modules/picomatch/lib/constants.js"(exports2, module2) {
    "use strict";
    var WIN_SLASH = "\\\\/";
    var WIN_NO_SLASH = `[^${WIN_SLASH}]`;
    var DOT_LITERAL = "\\.";
    var PLUS_LITERAL = "\\+";
    var QMARK_LITERAL = "\\?";
    var SLASH_LITERAL = "\\/";
    var ONE_CHAR = "(?=.)";
    var QMARK = "[^/]";
    var END_ANCHOR = `(?:${SLASH_LITERAL}|$)`;
    var START_ANCHOR = `(?:^|${SLASH_LITERAL})`;
    var DOTS_SLASH = `${DOT_LITERAL}{1,2}${END_ANCHOR}`;
    var NO_DOT = `(?!${DOT_LITERAL})`;
    var NO_DOTS = `(?!${START_ANCHOR}${DOTS_SLASH})`;
    var NO_DOT_SLASH = `(?!${DOT_LITERAL}{0,1}${END_ANCHOR})`;
    var NO_DOTS_SLASH = `(?!${DOTS_SLASH})`;
    var QMARK_NO_DOT = `[^.${SLASH_LITERAL}]`;
    var STAR = `${QMARK}*?`;
    var SEP = "/";
    var POSIX_CHARS = {
      DOT_LITERAL,
      PLUS_LITERAL,
      QMARK_LITERAL,
      SLASH_LITERAL,
      ONE_CHAR,
      QMARK,
      END_ANCHOR,
      DOTS_SLASH,
      NO_DOT,
      NO_DOTS,
      NO_DOT_SLASH,
      NO_DOTS_SLASH,
      QMARK_NO_DOT,
      STAR,
      START_ANCHOR,
      SEP
    };
    var WINDOWS_CHARS = {
      ...POSIX_CHARS,
      SLASH_LITERAL: `[${WIN_SLASH}]`,
      QMARK: WIN_NO_SLASH,
      STAR: `${WIN_NO_SLASH}*?`,
      DOTS_SLASH: `${DOT_LITERAL}{1,2}(?:[${WIN_SLASH}]|$)`,
      NO_DOT: `(?!${DOT_LITERAL})`,
      NO_DOTS: `(?!(?:^|[${WIN_SLASH}])${DOT_LITERAL}{1,2}(?:[${WIN_SLASH}]|$))`,
      NO_DOT_SLASH: `(?!${DOT_LITERAL}{0,1}(?:[${WIN_SLASH}]|$))`,
      NO_DOTS_SLASH: `(?!${DOT_LITERAL}{1,2}(?:[${WIN_SLASH}]|$))`,
      QMARK_NO_DOT: `[^.${WIN_SLASH}]`,
      START_ANCHOR: `(?:^|[${WIN_SLASH}])`,
      END_ANCHOR: `(?:[${WIN_SLASH}]|$)`,
      SEP: "\\"
    };
    var POSIX_REGEX_SOURCE = {
      alnum: "a-zA-Z0-9",
      alpha: "a-zA-Z",
      ascii: "\\x00-\\x7F",
      blank: " \\t",
      cntrl: "\\x00-\\x1F\\x7F",
      digit: "0-9",
      graph: "\\x21-\\x7E",
      lower: "a-z",
      print: "\\x20-\\x7E ",
      punct: "\\-!\"#$%&'()\\*+,./:;<=>?@[\\]^_`{|}~",
      space: " \\t\\r\\n\\v\\f",
      upper: "A-Z",
      word: "A-Za-z0-9_",
      xdigit: "A-Fa-f0-9"
    };
    module2.exports = {
      MAX_LENGTH: 1024 * 64,
      POSIX_REGEX_SOURCE,
      // regular expressions
      REGEX_BACKSLASH: /\\(?![*+?^${}(|)[\]])/g,
      REGEX_NON_SPECIAL_CHARS: /^[^@![\].,$*+?^{}()|\\/]+/,
      REGEX_SPECIAL_CHARS: /[-*+?.^${}(|)[\]]/,
      REGEX_SPECIAL_CHARS_BACKREF: /(\\?)((\W)(\3*))/g,
      REGEX_SPECIAL_CHARS_GLOBAL: /([-*+?.^${}(|)[\]])/g,
      REGEX_REMOVE_BACKSLASH: /(?:\[.*?[^\\]\]|\\(?=.))/g,
      // Replace globs with equivalent patterns to reduce parsing time.
      REPLACEMENTS: {
        "***": "*",
        "**/**": "**",
        "**/**/**": "**"
      },
      // Digits
      CHAR_0: 48,
      /* 0 */
      CHAR_9: 57,
      /* 9 */
      // Alphabet chars.
      CHAR_UPPERCASE_A: 65,
      /* A */
      CHAR_LOWERCASE_A: 97,
      /* a */
      CHAR_UPPERCASE_Z: 90,
      /* Z */
      CHAR_LOWERCASE_Z: 122,
      /* z */
      CHAR_LEFT_PARENTHESES: 40,
      /* ( */
      CHAR_RIGHT_PARENTHESES: 41,
      /* ) */
      CHAR_ASTERISK: 42,
      /* * */
      // Non-alphabetic chars.
      CHAR_AMPERSAND: 38,
      /* & */
      CHAR_AT: 64,
      /* @ */
      CHAR_BACKWARD_SLASH: 92,
      /* \ */
      CHAR_CARRIAGE_RETURN: 13,
      /* \r */
      CHAR_CIRCUMFLEX_ACCENT: 94,
      /* ^ */
      CHAR_COLON: 58,
      /* : */
      CHAR_COMMA: 44,
      /* , */
      CHAR_DOT: 46,
      /* . */
      CHAR_DOUBLE_QUOTE: 34,
      /* " */
      CHAR_EQUAL: 61,
      /* = */
      CHAR_EXCLAMATION_MARK: 33,
      /* ! */
      CHAR_FORM_FEED: 12,
      /* \f */
      CHAR_FORWARD_SLASH: 47,
      /* / */
      CHAR_GRAVE_ACCENT: 96,
      /* ` */
      CHAR_HASH: 35,
      /* # */
      CHAR_HYPHEN_MINUS: 45,
      /* - */
      CHAR_LEFT_ANGLE_BRACKET: 60,
      /* < */
      CHAR_LEFT_CURLY_BRACE: 123,
      /* { */
      CHAR_LEFT_SQUARE_BRACKET: 91,
      /* [ */
      CHAR_LINE_FEED: 10,
      /* \n */
      CHAR_NO_BREAK_SPACE: 160,
      /* \u00A0 */
      CHAR_PERCENT: 37,
      /* % */
      CHAR_PLUS: 43,
      /* + */
      CHAR_QUESTION_MARK: 63,
      /* ? */
      CHAR_RIGHT_ANGLE_BRACKET: 62,
      /* > */
      CHAR_RIGHT_CURLY_BRACE: 125,
      /* } */
      CHAR_RIGHT_SQUARE_BRACKET: 93,
      /* ] */
      CHAR_SEMICOLON: 59,
      /* ; */
      CHAR_SINGLE_QUOTE: 39,
      /* ' */
      CHAR_SPACE: 32,
      /*   */
      CHAR_TAB: 9,
      /* \t */
      CHAR_UNDERSCORE: 95,
      /* _ */
      CHAR_VERTICAL_LINE: 124,
      /* | */
      CHAR_ZERO_WIDTH_NOBREAK_SPACE: 65279,
      /* \uFEFF */
      /**
       * Create EXTGLOB_CHARS
       */
      extglobChars(chars) {
        return {
          "!": { type: "negate", open: "(?:(?!(?:", close: `))${chars.STAR})` },
          "?": { type: "qmark", open: "(?:", close: ")?" },
          "+": { type: "plus", open: "(?:", close: ")+" },
          "*": { type: "star", open: "(?:", close: ")*" },
          "@": { type: "at", open: "(?:", close: ")" }
        };
      },
      /**
       * Create GLOB_CHARS
       */
      globChars(win32) {
        return win32 === true ? WINDOWS_CHARS : POSIX_CHARS;
      }
    };
  }
});

// ../../node_modules/picomatch/lib/utils.js
var require_utils = __commonJS({
  "../../node_modules/picomatch/lib/utils.js"(exports2) {
    "use strict";
    var {
      REGEX_BACKSLASH,
      REGEX_REMOVE_BACKSLASH,
      REGEX_SPECIAL_CHARS,
      REGEX_SPECIAL_CHARS_GLOBAL
    } = require_constants();
    exports2.isObject = (val) => val !== null && typeof val === "object" && !Array.isArray(val);
    exports2.hasRegexChars = (str) => REGEX_SPECIAL_CHARS.test(str);
    exports2.isRegexChar = (str) => str.length === 1 && exports2.hasRegexChars(str);
    exports2.escapeRegex = (str) => str.replace(REGEX_SPECIAL_CHARS_GLOBAL, "\\$1");
    exports2.toPosixSlashes = (str) => str.replace(REGEX_BACKSLASH, "/");
    exports2.isWindows = () => {
      if (typeof navigator !== "undefined" && navigator.platform) {
        const platform = navigator.platform.toLowerCase();
        return platform === "win32" || platform === "windows";
      }
      if (typeof process !== "undefined" && process.platform) {
        return process.platform === "win32";
      }
      return false;
    };
    exports2.removeBackslashes = (str) => {
      return str.replace(REGEX_REMOVE_BACKSLASH, (match) => {
        return match === "\\" ? "" : match;
      });
    };
    exports2.escapeLast = (input, char, lastIdx) => {
      const idx = input.lastIndexOf(char, lastIdx);
      if (idx === -1) return input;
      if (input[idx - 1] === "\\") return exports2.escapeLast(input, char, idx - 1);
      return `${input.slice(0, idx)}\\${input.slice(idx)}`;
    };
    exports2.removePrefix = (input, state = {}) => {
      let output = input;
      if (output.startsWith("./")) {
        output = output.slice(2);
        state.prefix = "./";
      }
      return output;
    };
    exports2.wrapOutput = (input, state = {}, options = {}) => {
      const prepend = options.contains ? "" : "^";
      const append = options.contains ? "" : "$";
      let output = `${prepend}(?:${input})${append}`;
      if (state.negated === true) {
        output = `(?:^(?!${output}).*$)`;
      }
      return output;
    };
    exports2.basename = (path3, { windows } = {}) => {
      const segs = path3.split(windows ? /[\\/]/ : "/");
      const last = segs[segs.length - 1];
      if (last === "") {
        return segs[segs.length - 2];
      }
      return last;
    };
  }
});

// ../../node_modules/picomatch/lib/scan.js
var require_scan = __commonJS({
  "../../node_modules/picomatch/lib/scan.js"(exports2, module2) {
    "use strict";
    var utils = require_utils();
    var {
      CHAR_ASTERISK,
      /* * */
      CHAR_AT,
      /* @ */
      CHAR_BACKWARD_SLASH,
      /* \ */
      CHAR_COMMA,
      /* , */
      CHAR_DOT,
      /* . */
      CHAR_EXCLAMATION_MARK,
      /* ! */
      CHAR_FORWARD_SLASH,
      /* / */
      CHAR_LEFT_CURLY_BRACE,
      /* { */
      CHAR_LEFT_PARENTHESES,
      /* ( */
      CHAR_LEFT_SQUARE_BRACKET,
      /* [ */
      CHAR_PLUS,
      /* + */
      CHAR_QUESTION_MARK,
      /* ? */
      CHAR_RIGHT_CURLY_BRACE,
      /* } */
      CHAR_RIGHT_PARENTHESES,
      /* ) */
      CHAR_RIGHT_SQUARE_BRACKET
      /* ] */
    } = require_constants();
    var isPathSeparator = (code) => {
      return code === CHAR_FORWARD_SLASH || code === CHAR_BACKWARD_SLASH;
    };
    var depth = (token) => {
      if (token.isPrefix !== true) {
        token.depth = token.isGlobstar ? Infinity : 1;
      }
    };
    var scan = (input, options) => {
      const opts = options || {};
      const length = input.length - 1;
      const scanToEnd = opts.parts === true || opts.scanToEnd === true;
      const slashes = [];
      const tokens = [];
      const parts2 = [];
      let str = input;
      let index = -1;
      let start2 = 0;
      let lastIndex = 0;
      let isBrace = false;
      let isBracket = false;
      let isGlob = false;
      let isExtglob = false;
      let isGlobstar = false;
      let braceEscaped = false;
      let backslashes = false;
      let negated = false;
      let negatedExtglob = false;
      let finished = false;
      let braces = 0;
      let prev;
      let code;
      let token = { value: "", depth: 0, isGlob: false };
      const eos = () => index >= length;
      const peek = () => str.charCodeAt(index + 1);
      const advance = () => {
        prev = code;
        return str.charCodeAt(++index);
      };
      while (index < length) {
        code = advance();
        let next;
        if (code === CHAR_BACKWARD_SLASH) {
          backslashes = token.backslashes = true;
          code = advance();
          if (code === CHAR_LEFT_CURLY_BRACE) {
            braceEscaped = true;
          }
          continue;
        }
        if (braceEscaped === true || code === CHAR_LEFT_CURLY_BRACE) {
          braces++;
          while (eos() !== true && (code = advance())) {
            if (code === CHAR_BACKWARD_SLASH) {
              backslashes = token.backslashes = true;
              advance();
              continue;
            }
            if (code === CHAR_LEFT_CURLY_BRACE) {
              braces++;
              continue;
            }
            if (braceEscaped !== true && code === CHAR_DOT && (code = advance()) === CHAR_DOT) {
              isBrace = token.isBrace = true;
              isGlob = token.isGlob = true;
              finished = true;
              if (scanToEnd === true) {
                continue;
              }
              break;
            }
            if (braceEscaped !== true && code === CHAR_COMMA) {
              isBrace = token.isBrace = true;
              isGlob = token.isGlob = true;
              finished = true;
              if (scanToEnd === true) {
                continue;
              }
              break;
            }
            if (code === CHAR_RIGHT_CURLY_BRACE) {
              braces--;
              if (braces === 0) {
                braceEscaped = false;
                isBrace = token.isBrace = true;
                finished = true;
                break;
              }
            }
          }
          if (scanToEnd === true) {
            continue;
          }
          break;
        }
        if (code === CHAR_FORWARD_SLASH) {
          slashes.push(index);
          tokens.push(token);
          token = { value: "", depth: 0, isGlob: false };
          if (finished === true) continue;
          if (prev === CHAR_DOT && index === start2 + 1) {
            start2 += 2;
            continue;
          }
          lastIndex = index + 1;
          continue;
        }
        if (opts.noext !== true) {
          const isExtglobChar = code === CHAR_PLUS || code === CHAR_AT || code === CHAR_ASTERISK || code === CHAR_QUESTION_MARK || code === CHAR_EXCLAMATION_MARK;
          if (isExtglobChar === true && peek() === CHAR_LEFT_PARENTHESES) {
            isGlob = token.isGlob = true;
            isExtglob = token.isExtglob = true;
            finished = true;
            if (code === CHAR_EXCLAMATION_MARK && index === start2) {
              negatedExtglob = true;
            }
            if (scanToEnd === true) {
              while (eos() !== true && (code = advance())) {
                if (code === CHAR_BACKWARD_SLASH) {
                  backslashes = token.backslashes = true;
                  code = advance();
                  continue;
                }
                if (code === CHAR_RIGHT_PARENTHESES) {
                  isGlob = token.isGlob = true;
                  finished = true;
                  break;
                }
              }
              continue;
            }
            break;
          }
        }
        if (code === CHAR_ASTERISK) {
          if (prev === CHAR_ASTERISK) isGlobstar = token.isGlobstar = true;
          isGlob = token.isGlob = true;
          finished = true;
          if (scanToEnd === true) {
            continue;
          }
          break;
        }
        if (code === CHAR_QUESTION_MARK) {
          isGlob = token.isGlob = true;
          finished = true;
          if (scanToEnd === true) {
            continue;
          }
          break;
        }
        if (code === CHAR_LEFT_SQUARE_BRACKET) {
          while (eos() !== true && (next = advance())) {
            if (next === CHAR_BACKWARD_SLASH) {
              backslashes = token.backslashes = true;
              advance();
              continue;
            }
            if (next === CHAR_RIGHT_SQUARE_BRACKET) {
              isBracket = token.isBracket = true;
              isGlob = token.isGlob = true;
              finished = true;
              break;
            }
          }
          if (scanToEnd === true) {
            continue;
          }
          break;
        }
        if (opts.nonegate !== true && code === CHAR_EXCLAMATION_MARK && index === start2) {
          negated = token.negated = true;
          start2++;
          continue;
        }
        if (opts.noparen !== true && code === CHAR_LEFT_PARENTHESES) {
          isGlob = token.isGlob = true;
          if (scanToEnd === true) {
            while (eos() !== true && (code = advance())) {
              if (code === CHAR_LEFT_PARENTHESES) {
                backslashes = token.backslashes = true;
                code = advance();
                continue;
              }
              if (code === CHAR_RIGHT_PARENTHESES) {
                finished = true;
                break;
              }
            }
            continue;
          }
          break;
        }
        if (isGlob === true) {
          finished = true;
          if (scanToEnd === true) {
            continue;
          }
          break;
        }
      }
      if (opts.noext === true) {
        isExtglob = false;
        isGlob = false;
      }
      let base = str;
      let prefix = "";
      let glob = "";
      if (start2 > 0) {
        prefix = str.slice(0, start2);
        str = str.slice(start2);
        lastIndex -= start2;
      }
      if (base && isGlob === true && lastIndex > 0) {
        base = str.slice(0, lastIndex);
        glob = str.slice(lastIndex);
      } else if (isGlob === true) {
        base = "";
        glob = str;
      } else {
        base = str;
      }
      if (base && base !== "" && base !== "/" && base !== str) {
        if (isPathSeparator(base.charCodeAt(base.length - 1))) {
          base = base.slice(0, -1);
        }
      }
      if (opts.unescape === true) {
        if (glob) glob = utils.removeBackslashes(glob);
        if (base && backslashes === true) {
          base = utils.removeBackslashes(base);
        }
      }
      const state = {
        prefix,
        input,
        start: start2,
        base,
        glob,
        isBrace,
        isBracket,
        isGlob,
        isExtglob,
        isGlobstar,
        negated,
        negatedExtglob
      };
      if (opts.tokens === true) {
        state.maxDepth = 0;
        if (!isPathSeparator(code)) {
          tokens.push(token);
        }
        state.tokens = tokens;
      }
      if (opts.parts === true || opts.tokens === true) {
        let prevIndex;
        for (let idx = 0; idx < slashes.length; idx++) {
          const n = prevIndex ? prevIndex + 1 : start2;
          const i2 = slashes[idx];
          const value = input.slice(n, i2);
          if (opts.tokens) {
            if (idx === 0 && start2 !== 0) {
              tokens[idx].isPrefix = true;
              tokens[idx].value = prefix;
            } else {
              tokens[idx].value = value;
            }
            depth(tokens[idx]);
            state.maxDepth += tokens[idx].depth;
          }
          if (idx !== 0 || value !== "") {
            parts2.push(value);
          }
          prevIndex = i2;
        }
        if (prevIndex && prevIndex + 1 < input.length) {
          const value = input.slice(prevIndex + 1);
          parts2.push(value);
          if (opts.tokens) {
            tokens[tokens.length - 1].value = value;
            depth(tokens[tokens.length - 1]);
            state.maxDepth += tokens[tokens.length - 1].depth;
          }
        }
        state.slashes = slashes;
        state.parts = parts2;
      }
      return state;
    };
    module2.exports = scan;
  }
});

// ../../node_modules/picomatch/lib/parse.js
var require_parse = __commonJS({
  "../../node_modules/picomatch/lib/parse.js"(exports2, module2) {
    "use strict";
    var constants = require_constants();
    var utils = require_utils();
    var {
      MAX_LENGTH,
      POSIX_REGEX_SOURCE,
      REGEX_NON_SPECIAL_CHARS,
      REGEX_SPECIAL_CHARS_BACKREF,
      REPLACEMENTS
    } = constants;
    var expandRange = (args2, options) => {
      if (typeof options.expandRange === "function") {
        return options.expandRange(...args2, options);
      }
      args2.sort();
      const value = `[${args2.join("-")}]`;
      try {
        new RegExp(value);
      } catch (ex) {
        return args2.map((v) => utils.escapeRegex(v)).join("..");
      }
      return value;
    };
    var syntaxError = (type, char) => {
      return `Missing ${type}: "${char}" - use "\\\\${char}" to match literal characters`;
    };
    var parse3 = (input, options) => {
      if (typeof input !== "string") {
        throw new TypeError("Expected a string");
      }
      input = REPLACEMENTS[input] || input;
      const opts = { ...options };
      const max = typeof opts.maxLength === "number" ? Math.min(MAX_LENGTH, opts.maxLength) : MAX_LENGTH;
      let len = input.length;
      if (len > max) {
        throw new SyntaxError(`Input length: ${len}, exceeds maximum allowed length: ${max}`);
      }
      const bos = { type: "bos", value: "", output: opts.prepend || "" };
      const tokens = [bos];
      const capture = opts.capture ? "" : "?:";
      const PLATFORM_CHARS = constants.globChars(opts.windows);
      const EXTGLOB_CHARS = constants.extglobChars(PLATFORM_CHARS);
      const {
        DOT_LITERAL,
        PLUS_LITERAL,
        SLASH_LITERAL,
        ONE_CHAR,
        DOTS_SLASH,
        NO_DOT,
        NO_DOT_SLASH,
        NO_DOTS_SLASH,
        QMARK,
        QMARK_NO_DOT,
        STAR,
        START_ANCHOR
      } = PLATFORM_CHARS;
      const globstar = (opts2) => {
        return `(${capture}(?:(?!${START_ANCHOR}${opts2.dot ? DOTS_SLASH : DOT_LITERAL}).)*?)`;
      };
      const nodot = opts.dot ? "" : NO_DOT;
      const qmarkNoDot = opts.dot ? QMARK : QMARK_NO_DOT;
      let star = opts.bash === true ? globstar(opts) : STAR;
      if (opts.capture) {
        star = `(${star})`;
      }
      if (typeof opts.noext === "boolean") {
        opts.noextglob = opts.noext;
      }
      const state = {
        input,
        index: -1,
        start: 0,
        dot: opts.dot === true,
        consumed: "",
        output: "",
        prefix: "",
        backtrack: false,
        negated: false,
        brackets: 0,
        braces: 0,
        parens: 0,
        quotes: 0,
        globstar: false,
        tokens
      };
      input = utils.removePrefix(input, state);
      len = input.length;
      const extglobs = [];
      const braces = [];
      const stack = [];
      let prev = bos;
      let value;
      const eos = () => state.index === len - 1;
      const peek = state.peek = (n = 1) => input[state.index + n];
      const advance = state.advance = () => input[++state.index] || "";
      const remaining = () => input.slice(state.index + 1);
      const consume = (value2 = "", num = 0) => {
        state.consumed += value2;
        state.index += num;
      };
      const append = (token) => {
        state.output += token.output != null ? token.output : token.value;
        consume(token.value);
      };
      const negate = () => {
        let count = 1;
        while (peek() === "!" && (peek(2) !== "(" || peek(3) === "?")) {
          advance();
          state.start++;
          count++;
        }
        if (count % 2 === 0) {
          return false;
        }
        state.negated = true;
        state.start++;
        return true;
      };
      const increment = (type) => {
        state[type]++;
        stack.push(type);
      };
      const decrement = (type) => {
        state[type]--;
        stack.pop();
      };
      const push = (tok) => {
        if (prev.type === "globstar") {
          const isBrace = state.braces > 0 && (tok.type === "comma" || tok.type === "brace");
          const isExtglob = tok.extglob === true || extglobs.length && (tok.type === "pipe" || tok.type === "paren");
          if (tok.type !== "slash" && tok.type !== "paren" && !isBrace && !isExtglob) {
            state.output = state.output.slice(0, -prev.output.length);
            prev.type = "star";
            prev.value = "*";
            prev.output = star;
            state.output += prev.output;
          }
        }
        if (extglobs.length && tok.type !== "paren") {
          extglobs[extglobs.length - 1].inner += tok.value;
        }
        if (tok.value || tok.output) append(tok);
        if (prev && prev.type === "text" && tok.type === "text") {
          prev.output = (prev.output || prev.value) + tok.value;
          prev.value += tok.value;
          return;
        }
        tok.prev = prev;
        tokens.push(tok);
        prev = tok;
      };
      const extglobOpen = (type, value2) => {
        const token = { ...EXTGLOB_CHARS[value2], conditions: 1, inner: "" };
        token.prev = prev;
        token.parens = state.parens;
        token.output = state.output;
        const output = (opts.capture ? "(" : "") + token.open;
        increment("parens");
        push({ type, value: value2, output: state.output ? "" : ONE_CHAR });
        push({ type: "paren", extglob: true, value: advance(), output });
        extglobs.push(token);
      };
      const extglobClose = (token) => {
        let output = token.close + (opts.capture ? ")" : "");
        let rest;
        if (token.type === "negate") {
          let extglobStar = star;
          if (token.inner && token.inner.length > 1 && token.inner.includes("/")) {
            extglobStar = globstar(opts);
          }
          if (extglobStar !== star || eos() || /^\)+$/.test(remaining())) {
            output = token.close = `)$))${extglobStar}`;
          }
          if (token.inner.includes("*") && (rest = remaining()) && /^\.[^\\/.]+$/.test(rest)) {
            const expression = parse3(rest, { ...options, fastpaths: false }).output;
            output = token.close = `)${expression})${extglobStar})`;
          }
          if (token.prev.type === "bos") {
            state.negatedExtglob = true;
          }
        }
        push({ type: "paren", extglob: true, value, output });
        decrement("parens");
      };
      if (opts.fastpaths !== false && !/(^[*!]|[/()[\]{}"])/.test(input)) {
        let backslashes = false;
        let output = input.replace(REGEX_SPECIAL_CHARS_BACKREF, (m, esc, chars, first, rest, index) => {
          if (first === "\\") {
            backslashes = true;
            return m;
          }
          if (first === "?") {
            if (esc) {
              return esc + first + (rest ? QMARK.repeat(rest.length) : "");
            }
            if (index === 0) {
              return qmarkNoDot + (rest ? QMARK.repeat(rest.length) : "");
            }
            return QMARK.repeat(chars.length);
          }
          if (first === ".") {
            return DOT_LITERAL.repeat(chars.length);
          }
          if (first === "*") {
            if (esc) {
              return esc + first + (rest ? star : "");
            }
            return star;
          }
          return esc ? m : `\\${m}`;
        });
        if (backslashes === true) {
          if (opts.unescape === true) {
            output = output.replace(/\\/g, "");
          } else {
            output = output.replace(/\\+/g, (m) => {
              return m.length % 2 === 0 ? "\\\\" : m ? "\\" : "";
            });
          }
        }
        if (output === input && opts.contains === true) {
          state.output = input;
          return state;
        }
        state.output = utils.wrapOutput(output, state, options);
        return state;
      }
      while (!eos()) {
        value = advance();
        if (value === "\0") {
          continue;
        }
        if (value === "\\") {
          const next = peek();
          if (next === "/" && opts.bash !== true) {
            continue;
          }
          if (next === "." || next === ";") {
            continue;
          }
          if (!next) {
            value += "\\";
            push({ type: "text", value });
            continue;
          }
          const match = /^\\+/.exec(remaining());
          let slashes = 0;
          if (match && match[0].length > 2) {
            slashes = match[0].length;
            state.index += slashes;
            if (slashes % 2 !== 0) {
              value += "\\";
            }
          }
          if (opts.unescape === true) {
            value = advance();
          } else {
            value += advance();
          }
          if (state.brackets === 0) {
            push({ type: "text", value });
            continue;
          }
        }
        if (state.brackets > 0 && (value !== "]" || prev.value === "[" || prev.value === "[^")) {
          if (opts.posix !== false && value === ":") {
            const inner = prev.value.slice(1);
            if (inner.includes("[")) {
              prev.posix = true;
              if (inner.includes(":")) {
                const idx = prev.value.lastIndexOf("[");
                const pre = prev.value.slice(0, idx);
                const rest2 = prev.value.slice(idx + 2);
                const posix = POSIX_REGEX_SOURCE[rest2];
                if (posix) {
                  prev.value = pre + posix;
                  state.backtrack = true;
                  advance();
                  if (!bos.output && tokens.indexOf(prev) === 1) {
                    bos.output = ONE_CHAR;
                  }
                  continue;
                }
              }
            }
          }
          if (value === "[" && peek() !== ":" || value === "-" && peek() === "]") {
            value = `\\${value}`;
          }
          if (value === "]" && (prev.value === "[" || prev.value === "[^")) {
            value = `\\${value}`;
          }
          if (opts.posix === true && value === "!" && prev.value === "[") {
            value = "^";
          }
          prev.value += value;
          append({ value });
          continue;
        }
        if (state.quotes === 1 && value !== '"') {
          value = utils.escapeRegex(value);
          prev.value += value;
          append({ value });
          continue;
        }
        if (value === '"') {
          state.quotes = state.quotes === 1 ? 0 : 1;
          if (opts.keepQuotes === true) {
            push({ type: "text", value });
          }
          continue;
        }
        if (value === "(") {
          increment("parens");
          push({ type: "paren", value });
          continue;
        }
        if (value === ")") {
          if (state.parens === 0 && opts.strictBrackets === true) {
            throw new SyntaxError(syntaxError("opening", "("));
          }
          const extglob = extglobs[extglobs.length - 1];
          if (extglob && state.parens === extglob.parens + 1) {
            extglobClose(extglobs.pop());
            continue;
          }
          push({ type: "paren", value, output: state.parens ? ")" : "\\)" });
          decrement("parens");
          continue;
        }
        if (value === "[") {
          if (opts.nobracket === true || !remaining().includes("]")) {
            if (opts.nobracket !== true && opts.strictBrackets === true) {
              throw new SyntaxError(syntaxError("closing", "]"));
            }
            value = `\\${value}`;
          } else {
            increment("brackets");
          }
          push({ type: "bracket", value });
          continue;
        }
        if (value === "]") {
          if (opts.nobracket === true || prev && prev.type === "bracket" && prev.value.length === 1) {
            push({ type: "text", value, output: `\\${value}` });
            continue;
          }
          if (state.brackets === 0) {
            if (opts.strictBrackets === true) {
              throw new SyntaxError(syntaxError("opening", "["));
            }
            push({ type: "text", value, output: `\\${value}` });
            continue;
          }
          decrement("brackets");
          const prevValue = prev.value.slice(1);
          if (prev.posix !== true && prevValue[0] === "^" && !prevValue.includes("/")) {
            value = `/${value}`;
          }
          prev.value += value;
          append({ value });
          if (opts.literalBrackets === false || utils.hasRegexChars(prevValue)) {
            continue;
          }
          const escaped = utils.escapeRegex(prev.value);
          state.output = state.output.slice(0, -prev.value.length);
          if (opts.literalBrackets === true) {
            state.output += escaped;
            prev.value = escaped;
            continue;
          }
          prev.value = `(${capture}${escaped}|${prev.value})`;
          state.output += prev.value;
          continue;
        }
        if (value === "{" && opts.nobrace !== true) {
          increment("braces");
          const open = {
            type: "brace",
            value,
            output: "(",
            outputIndex: state.output.length,
            tokensIndex: state.tokens.length
          };
          braces.push(open);
          push(open);
          continue;
        }
        if (value === "}") {
          const brace = braces[braces.length - 1];
          if (opts.nobrace === true || !brace) {
            push({ type: "text", value, output: value });
            continue;
          }
          let output = ")";
          if (brace.dots === true) {
            const arr = tokens.slice();
            const range = [];
            for (let i2 = arr.length - 1; i2 >= 0; i2--) {
              tokens.pop();
              if (arr[i2].type === "brace") {
                break;
              }
              if (arr[i2].type !== "dots") {
                range.unshift(arr[i2].value);
              }
            }
            output = expandRange(range, opts);
            state.backtrack = true;
          }
          if (brace.comma !== true && brace.dots !== true) {
            const out2 = state.output.slice(0, brace.outputIndex);
            const toks = state.tokens.slice(brace.tokensIndex);
            brace.value = brace.output = "\\{";
            value = output = "\\}";
            state.output = out2;
            for (const t of toks) {
              state.output += t.output || t.value;
            }
          }
          push({ type: "brace", value, output });
          decrement("braces");
          braces.pop();
          continue;
        }
        if (value === "|") {
          if (extglobs.length > 0) {
            extglobs[extglobs.length - 1].conditions++;
          }
          push({ type: "text", value });
          continue;
        }
        if (value === ",") {
          let output = value;
          const brace = braces[braces.length - 1];
          if (brace && stack[stack.length - 1] === "braces") {
            brace.comma = true;
            output = "|";
          }
          push({ type: "comma", value, output });
          continue;
        }
        if (value === "/") {
          if (prev.type === "dot" && state.index === state.start + 1) {
            state.start = state.index + 1;
            state.consumed = "";
            state.output = "";
            tokens.pop();
            prev = bos;
            continue;
          }
          push({ type: "slash", value, output: SLASH_LITERAL });
          continue;
        }
        if (value === ".") {
          if (state.braces > 0 && prev.type === "dot") {
            if (prev.value === ".") prev.output = DOT_LITERAL;
            const brace = braces[braces.length - 1];
            prev.type = "dots";
            prev.output += value;
            prev.value += value;
            brace.dots = true;
            continue;
          }
          if (state.braces + state.parens === 0 && prev.type !== "bos" && prev.type !== "slash") {
            push({ type: "text", value, output: DOT_LITERAL });
            continue;
          }
          push({ type: "dot", value, output: DOT_LITERAL });
          continue;
        }
        if (value === "?") {
          const isGroup = prev && prev.value === "(";
          if (!isGroup && opts.noextglob !== true && peek() === "(" && peek(2) !== "?") {
            extglobOpen("qmark", value);
            continue;
          }
          if (prev && prev.type === "paren") {
            const next = peek();
            let output = value;
            if (prev.value === "(" && !/[!=<:]/.test(next) || next === "<" && !/<([!=]|\w+>)/.test(remaining())) {
              output = `\\${value}`;
            }
            push({ type: "text", value, output });
            continue;
          }
          if (opts.dot !== true && (prev.type === "slash" || prev.type === "bos")) {
            push({ type: "qmark", value, output: QMARK_NO_DOT });
            continue;
          }
          push({ type: "qmark", value, output: QMARK });
          continue;
        }
        if (value === "!") {
          if (opts.noextglob !== true && peek() === "(") {
            if (peek(2) !== "?" || !/[!=<:]/.test(peek(3))) {
              extglobOpen("negate", value);
              continue;
            }
          }
          if (opts.nonegate !== true && state.index === 0) {
            negate();
            continue;
          }
        }
        if (value === "+") {
          if (opts.noextglob !== true && peek() === "(" && peek(2) !== "?") {
            extglobOpen("plus", value);
            continue;
          }
          if (prev && prev.value === "(" || opts.regex === false) {
            push({ type: "plus", value, output: PLUS_LITERAL });
            continue;
          }
          if (prev && (prev.type === "bracket" || prev.type === "paren" || prev.type === "brace") || state.parens > 0) {
            push({ type: "plus", value });
            continue;
          }
          push({ type: "plus", value: PLUS_LITERAL });
          continue;
        }
        if (value === "@") {
          if (opts.noextglob !== true && peek() === "(" && peek(2) !== "?") {
            push({ type: "at", extglob: true, value, output: "" });
            continue;
          }
          push({ type: "text", value });
          continue;
        }
        if (value !== "*") {
          if (value === "$" || value === "^") {
            value = `\\${value}`;
          }
          const match = REGEX_NON_SPECIAL_CHARS.exec(remaining());
          if (match) {
            value += match[0];
            state.index += match[0].length;
          }
          push({ type: "text", value });
          continue;
        }
        if (prev && (prev.type === "globstar" || prev.star === true)) {
          prev.type = "star";
          prev.star = true;
          prev.value += value;
          prev.output = star;
          state.backtrack = true;
          state.globstar = true;
          consume(value);
          continue;
        }
        let rest = remaining();
        if (opts.noextglob !== true && /^\([^?]/.test(rest)) {
          extglobOpen("star", value);
          continue;
        }
        if (prev.type === "star") {
          if (opts.noglobstar === true) {
            consume(value);
            continue;
          }
          const prior = prev.prev;
          const before = prior.prev;
          const isStart = prior.type === "slash" || prior.type === "bos";
          const afterStar = before && (before.type === "star" || before.type === "globstar");
          if (opts.bash === true && (!isStart || rest[0] && rest[0] !== "/")) {
            push({ type: "star", value, output: "" });
            continue;
          }
          const isBrace = state.braces > 0 && (prior.type === "comma" || prior.type === "brace");
          const isExtglob = extglobs.length && (prior.type === "pipe" || prior.type === "paren");
          if (!isStart && prior.type !== "paren" && !isBrace && !isExtglob) {
            push({ type: "star", value, output: "" });
            continue;
          }
          while (rest.slice(0, 3) === "/**") {
            const after = input[state.index + 4];
            if (after && after !== "/") {
              break;
            }
            rest = rest.slice(3);
            consume("/**", 3);
          }
          if (prior.type === "bos" && eos()) {
            prev.type = "globstar";
            prev.value += value;
            prev.output = globstar(opts);
            state.output = prev.output;
            state.globstar = true;
            consume(value);
            continue;
          }
          if (prior.type === "slash" && prior.prev.type !== "bos" && !afterStar && eos()) {
            state.output = state.output.slice(0, -(prior.output + prev.output).length);
            prior.output = `(?:${prior.output}`;
            prev.type = "globstar";
            prev.output = globstar(opts) + (opts.strictSlashes ? ")" : "|$)");
            prev.value += value;
            state.globstar = true;
            state.output += prior.output + prev.output;
            consume(value);
            continue;
          }
          if (prior.type === "slash" && prior.prev.type !== "bos" && rest[0] === "/") {
            const end = rest[1] !== void 0 ? "|$" : "";
            state.output = state.output.slice(0, -(prior.output + prev.output).length);
            prior.output = `(?:${prior.output}`;
            prev.type = "globstar";
            prev.output = `${globstar(opts)}${SLASH_LITERAL}|${SLASH_LITERAL}${end})`;
            prev.value += value;
            state.output += prior.output + prev.output;
            state.globstar = true;
            consume(value + advance());
            push({ type: "slash", value: "/", output: "" });
            continue;
          }
          if (prior.type === "bos" && rest[0] === "/") {
            prev.type = "globstar";
            prev.value += value;
            prev.output = `(?:^|${SLASH_LITERAL}|${globstar(opts)}${SLASH_LITERAL})`;
            state.output = prev.output;
            state.globstar = true;
            consume(value + advance());
            push({ type: "slash", value: "/", output: "" });
            continue;
          }
          state.output = state.output.slice(0, -prev.output.length);
          prev.type = "globstar";
          prev.output = globstar(opts);
          prev.value += value;
          state.output += prev.output;
          state.globstar = true;
          consume(value);
          continue;
        }
        const token = { type: "star", value, output: star };
        if (opts.bash === true) {
          token.output = ".*?";
          if (prev.type === "bos" || prev.type === "slash") {
            token.output = nodot + token.output;
          }
          push(token);
          continue;
        }
        if (prev && (prev.type === "bracket" || prev.type === "paren") && opts.regex === true) {
          token.output = value;
          push(token);
          continue;
        }
        if (state.index === state.start || prev.type === "slash" || prev.type === "dot") {
          if (prev.type === "dot") {
            state.output += NO_DOT_SLASH;
            prev.output += NO_DOT_SLASH;
          } else if (opts.dot === true) {
            state.output += NO_DOTS_SLASH;
            prev.output += NO_DOTS_SLASH;
          } else {
            state.output += nodot;
            prev.output += nodot;
          }
          if (peek() !== "*") {
            state.output += ONE_CHAR;
            prev.output += ONE_CHAR;
          }
        }
        push(token);
      }
      while (state.brackets > 0) {
        if (opts.strictBrackets === true) throw new SyntaxError(syntaxError("closing", "]"));
        state.output = utils.escapeLast(state.output, "[");
        decrement("brackets");
      }
      while (state.parens > 0) {
        if (opts.strictBrackets === true) throw new SyntaxError(syntaxError("closing", ")"));
        state.output = utils.escapeLast(state.output, "(");
        decrement("parens");
      }
      while (state.braces > 0) {
        if (opts.strictBrackets === true) throw new SyntaxError(syntaxError("closing", "}"));
        state.output = utils.escapeLast(state.output, "{");
        decrement("braces");
      }
      if (opts.strictSlashes !== true && (prev.type === "star" || prev.type === "bracket")) {
        push({ type: "maybe_slash", value: "", output: `${SLASH_LITERAL}?` });
      }
      if (state.backtrack === true) {
        state.output = "";
        for (const token of state.tokens) {
          state.output += token.output != null ? token.output : token.value;
          if (token.suffix) {
            state.output += token.suffix;
          }
        }
      }
      return state;
    };
    parse3.fastpaths = (input, options) => {
      const opts = { ...options };
      const max = typeof opts.maxLength === "number" ? Math.min(MAX_LENGTH, opts.maxLength) : MAX_LENGTH;
      const len = input.length;
      if (len > max) {
        throw new SyntaxError(`Input length: ${len}, exceeds maximum allowed length: ${max}`);
      }
      input = REPLACEMENTS[input] || input;
      const {
        DOT_LITERAL,
        SLASH_LITERAL,
        ONE_CHAR,
        DOTS_SLASH,
        NO_DOT,
        NO_DOTS,
        NO_DOTS_SLASH,
        STAR,
        START_ANCHOR
      } = constants.globChars(opts.windows);
      const nodot = opts.dot ? NO_DOTS : NO_DOT;
      const slashDot = opts.dot ? NO_DOTS_SLASH : NO_DOT;
      const capture = opts.capture ? "" : "?:";
      const state = { negated: false, prefix: "" };
      let star = opts.bash === true ? ".*?" : STAR;
      if (opts.capture) {
        star = `(${star})`;
      }
      const globstar = (opts2) => {
        if (opts2.noglobstar === true) return star;
        return `(${capture}(?:(?!${START_ANCHOR}${opts2.dot ? DOTS_SLASH : DOT_LITERAL}).)*?)`;
      };
      const create = (str) => {
        switch (str) {
          case "*":
            return `${nodot}${ONE_CHAR}${star}`;
          case ".*":
            return `${DOT_LITERAL}${ONE_CHAR}${star}`;
          case "*.*":
            return `${nodot}${star}${DOT_LITERAL}${ONE_CHAR}${star}`;
          case "*/*":
            return `${nodot}${star}${SLASH_LITERAL}${ONE_CHAR}${slashDot}${star}`;
          case "**":
            return nodot + globstar(opts);
          case "**/*":
            return `(?:${nodot}${globstar(opts)}${SLASH_LITERAL})?${slashDot}${ONE_CHAR}${star}`;
          case "**/*.*":
            return `(?:${nodot}${globstar(opts)}${SLASH_LITERAL})?${slashDot}${star}${DOT_LITERAL}${ONE_CHAR}${star}`;
          case "**/.*":
            return `(?:${nodot}${globstar(opts)}${SLASH_LITERAL})?${DOT_LITERAL}${ONE_CHAR}${star}`;
          default: {
            const match = /^(.*?)\.(\w+)$/.exec(str);
            if (!match) return;
            const source2 = create(match[1]);
            if (!source2) return;
            return source2 + DOT_LITERAL + match[2];
          }
        }
      };
      const output = utils.removePrefix(input, state);
      let source = create(output);
      if (source && opts.strictSlashes !== true) {
        source += `${SLASH_LITERAL}?`;
      }
      return source;
    };
    module2.exports = parse3;
  }
});

// ../../node_modules/picomatch/lib/picomatch.js
var require_picomatch = __commonJS({
  "../../node_modules/picomatch/lib/picomatch.js"(exports2, module2) {
    "use strict";
    var scan = require_scan();
    var parse3 = require_parse();
    var utils = require_utils();
    var constants = require_constants();
    var isObject = (val) => val && typeof val === "object" && !Array.isArray(val);
    var picomatch2 = (glob, options, returnState = false) => {
      if (Array.isArray(glob)) {
        const fns = glob.map((input) => picomatch2(input, options, returnState));
        const arrayMatcher = (str) => {
          for (const isMatch of fns) {
            const state2 = isMatch(str);
            if (state2) return state2;
          }
          return false;
        };
        return arrayMatcher;
      }
      const isState = isObject(glob) && glob.tokens && glob.input;
      if (glob === "" || typeof glob !== "string" && !isState) {
        throw new TypeError("Expected pattern to be a non-empty string");
      }
      const opts = options || {};
      const posix = opts.windows;
      const regex = isState ? picomatch2.compileRe(glob, options) : picomatch2.makeRe(glob, options, false, true);
      const state = regex.state;
      delete regex.state;
      let isIgnored = () => false;
      if (opts.ignore) {
        const ignoreOpts = { ...options, ignore: null, onMatch: null, onResult: null };
        isIgnored = picomatch2(opts.ignore, ignoreOpts, returnState);
      }
      const matcher = (input, returnObject = false) => {
        const { isMatch, match, output } = picomatch2.test(input, regex, options, { glob, posix });
        const result = { glob, state, regex, posix, input, output, match, isMatch };
        if (typeof opts.onResult === "function") {
          opts.onResult(result);
        }
        if (isMatch === false) {
          result.isMatch = false;
          return returnObject ? result : false;
        }
        if (isIgnored(input)) {
          if (typeof opts.onIgnore === "function") {
            opts.onIgnore(result);
          }
          result.isMatch = false;
          return returnObject ? result : false;
        }
        if (typeof opts.onMatch === "function") {
          opts.onMatch(result);
        }
        return returnObject ? result : true;
      };
      if (returnState) {
        matcher.state = state;
      }
      return matcher;
    };
    picomatch2.test = (input, regex, options, { glob, posix } = {}) => {
      if (typeof input !== "string") {
        throw new TypeError("Expected input to be a string");
      }
      if (input === "") {
        return { isMatch: false, output: "" };
      }
      const opts = options || {};
      const format2 = opts.format || (posix ? utils.toPosixSlashes : null);
      let match = input === glob;
      let output = match && format2 ? format2(input) : input;
      if (match === false) {
        output = format2 ? format2(input) : input;
        match = output === glob;
      }
      if (match === false || opts.capture === true) {
        if (opts.matchBase === true || opts.basename === true) {
          match = picomatch2.matchBase(input, regex, options, posix);
        } else {
          match = regex.exec(output);
        }
      }
      return { isMatch: Boolean(match), match, output };
    };
    picomatch2.matchBase = (input, glob, options) => {
      const regex = glob instanceof RegExp ? glob : picomatch2.makeRe(glob, options);
      return regex.test(utils.basename(input));
    };
    picomatch2.isMatch = (str, patterns, options) => picomatch2(patterns, options)(str);
    picomatch2.parse = (pattern, options) => {
      if (Array.isArray(pattern)) return pattern.map((p) => picomatch2.parse(p, options));
      return parse3(pattern, { ...options, fastpaths: false });
    };
    picomatch2.scan = (input, options) => scan(input, options);
    picomatch2.compileRe = (state, options, returnOutput = false, returnState = false) => {
      if (returnOutput === true) {
        return state.output;
      }
      const opts = options || {};
      const prepend = opts.contains ? "" : "^";
      const append = opts.contains ? "" : "$";
      let source = `${prepend}(?:${state.output})${append}`;
      if (state && state.negated === true) {
        source = `^(?!${source}).*$`;
      }
      const regex = picomatch2.toRegex(source, options);
      if (returnState === true) {
        regex.state = state;
      }
      return regex;
    };
    picomatch2.makeRe = (input, options = {}, returnOutput = false, returnState = false) => {
      if (!input || typeof input !== "string") {
        throw new TypeError("Expected a non-empty string");
      }
      let parsed = { negated: false, fastpaths: true };
      if (options.fastpaths !== false && (input[0] === "." || input[0] === "*")) {
        parsed.output = parse3.fastpaths(input, options);
      }
      if (!parsed.output) {
        parsed = parse3(input, options);
      }
      return picomatch2.compileRe(parsed, options, returnOutput, returnState);
    };
    picomatch2.toRegex = (source, options) => {
      try {
        const opts = options || {};
        return new RegExp(source, opts.flags || (opts.nocase ? "i" : ""));
      } catch (err3) {
        if (options && options.debug === true) throw err3;
        return /$^/;
      }
    };
    picomatch2.constants = constants;
    module2.exports = picomatch2;
  }
});

// ../../node_modules/picomatch/index.js
var require_picomatch2 = __commonJS({
  "../../node_modules/picomatch/index.js"(exports2, module2) {
    "use strict";
    var pico = require_picomatch();
    var utils = require_utils();
    function picomatch2(glob, options, returnState = false) {
      if (options && (options.windows === null || options.windows === void 0)) {
        options = { ...options, windows: utils.isWindows() };
      }
      return pico(glob, options, returnState);
    }
    Object.assign(picomatch2, pico);
    module2.exports = picomatch2;
  }
});

// src/main.ts
import { dirname as dirname2, join as join7 } from "node:path";
import { fileURLToPath } from "node:url";

// ../core/src/limits.ts
var MAX_FILE_BYTES = 1e6;
var MAX_CHILD_BOXES = 7;
var MAX_LEAF_FILES = 25;
var MAX_NAME_CHARS = 40;
var MAX_DESCRIPTION_CHARS = 160;
var MAX_LABEL_CHARS = 30;

// ../core/src/scan.ts
var import_ignore = __toESM(require_ignore(), 1);
import { execFile, spawn } from "node:child_process";
import { existsSync, promises as fs2, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
var execFileP = promisify(execFile);
var EXTS = {
  ".ts": "ts",
  ".tsx": "tsx",
  ".js": "js",
  ".jsx": "js",
  ".mjs": "js",
  ".cjs": "js",
  ".py": "py"
};
function toPosix(p) {
  return p.replace(/\\/g, "/");
}
function detectLang(path3) {
  const base = toPosix(path3).split("/").pop() ?? "";
  const i2 = base.lastIndexOf(".");
  if (i2 < 0) return null;
  return EXTS[base.slice(i2).toLowerCase()] ?? null;
}
function isTestFile(path3) {
  const parts2 = toPosix(path3).split("/");
  const base = parts2[parts2.length - 1];
  if (parts2.slice(0, -1).some((s) => s === "__tests__" || s === "tests" || s === "test" || s === "e2e")) return true;
  return /\.(test|spec)\./.test(base) || /^test_.*\.py$/.test(base) || /_test\.py$/.test(base) || base === "conftest.py";
}
function excluded(p) {
  return p.split("/").some((s) => s === "node_modules" || s === ".codemap");
}
async function accept(root, rel) {
  if (excluded(rel) || detectLang(rel) === null) return false;
  try {
    const st = await fs2.stat(join(root, rel));
    return st.isFile() && st.size <= MAX_FILE_BYTES;
  } catch {
    return false;
  }
}
var realPosix = (p) => toPosix(realpathSync.native(resolve(p))).replace(/\/+$/, "");
async function usesGit(root) {
  try {
    const top = realPosix((await execFileP("git", ["-C", root, "rev-parse", "--show-toplevel"])).stdout.trim());
    const here = realPosix(root);
    if (top.toLowerCase() === here.toLowerCase()) return true;
    return (await gitIgnored(top, [here.slice(top.length + 1)])).size === 0;
  } catch {
    return false;
  }
}
async function gitFiles(root, folders = []) {
  const { stdout } = await execFileP(
    "git",
    ["-C", root, "--literal-pathspecs", "ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", ...folders],
    { maxBuffer: 256 * 1024 * 1024 }
  );
  return stdout.split("\0").filter(Boolean).map(toPosix);
}
async function gitList(root) {
  if (!await usesGit(root)) return null;
  try {
    return await gitFiles(root);
  } catch {
    return null;
  }
}
function gitIgnored(root, paths) {
  return new Promise((resolve4, reject) => {
    const git = spawn("git", ["-C", root, "check-ignore", "-z", "--stdin"], { stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
    const out2 = [];
    git.stdout.on("data", (d) => out2.push(d));
    git.stdin.on("error", () => {
    });
    git.on("error", reject);
    git.on("close", (code) => code === 0 || code === 1 ? resolve4(new Set(Buffer.concat(out2).toString("utf8").split("\0").filter(Boolean).map(toPosix))) : reject(new Error(`git check-ignore exited ${code}`)));
    git.stdin.end(paths.map((p) => `${p}\0`).join(""));
  });
}
var parentOf = (path3) => path3.slice(0, Math.max(0, path3.lastIndexOf("/")));
function ignoreRules(root) {
  const read = /* @__PURE__ */ new Map();
  const rulesIn = (dir) => {
    let rules = read.get(dir);
    if (!rules) {
      rules = fs2.readFile(join(root, dir, ".gitignore"), "utf8").then((text) => (0, import_ignore.default)().add(text), () => null);
      read.set(dir, rules);
    }
    return rules;
  };
  const own = async (path3, isDir) => {
    for (let dir = parentOf(path3); ; dir = parentOf(dir)) {
      const verdict = (await rulesIn(dir))?.test(`${dir === "" ? path3 : path3.slice(dir.length + 1)}${isDir ? "/" : ""}`);
      if (verdict?.ignored) return true;
      if (verdict?.unignored || dir === "") return false;
    }
  };
  const any = async (path3, isDir) => {
    for (const d of foldersAbove(path3)) if (await own(d, true)) return true;
    return own(path3, isDir);
  };
  return { own, any };
}
var TooManyEntries = class extends Error {
};
async function walkList(root, maxEntries = Infinity) {
  const rules = ignoreRules(root);
  const out2 = [];
  let entriesSeen = 0;
  async function walk3(rel) {
    let entries;
    try {
      entries = await fs2.readdir(join(root, rel), { withFileTypes: true });
    } catch {
      return;
    }
    entriesSeen += entries.length;
    if (entriesSeen > maxEntries) throw new TooManyEntries();
    for (const e of entries) {
      const r2 = rel ? `${rel}/${e.name}` : e.name;
      if (e.name === "node_modules" || e.name === ".codemap" || e.name === ".git") continue;
      if (e.isDirectory()) {
        if (!await rules.own(r2, true)) await walk3(r2);
      } else if (e.isFile() && !await rules.own(r2, false)) out2.push(r2);
    }
  }
  await walk3("");
  return out2;
}
async function listKept(root, keep) {
  return keepOf(root, await gitList(root) ?? await walkList(root), keep);
}
var STAT_BATCH = 64;
async function keepOf(root, candidates, keep) {
  const all = [...new Set(candidates)];
  const kept = [];
  for (let i2 = 0; i2 < all.length; i2 += STAT_BATCH) {
    const batch = all.slice(i2, i2 + STAT_BATCH);
    const ok = await Promise.all(batch.map((rel) => keep(root, rel)));
    kept.push(...batch.filter((_, k) => ok[k]));
  }
  return kept.sort();
}
function listSourceFiles(root) {
  return listKept(root, accept);
}
function foldersAbove(path3) {
  const parts2 = path3.split("/").slice(0, -1);
  return parts2.map((_, i2) => parts2.slice(0, i2 + 1).join("/"));
}

// ../core/src/parse/index.ts
import { createHash as createHash3 } from "node:crypto";
import { promises as fs3 } from "node:fs";
import { join as join3 } from "node:path";

// ../core/src/parse/python.ts
import { createHash } from "node:crypto";

// ../core/src/parse/loader.ts
var import_web_tree_sitter = __toESM(require_tree_sitter(), 1);
import { createRequire } from "node:module";
import { join as join2 } from "node:path";
var require2 = createRequire(import.meta.url);
var GRAMMAR_FILES = {
  ts: "tree-sitter-typescript.wasm",
  tsx: "tree-sitter-tsx.wasm",
  js: "tree-sitter-javascript.wasm",
  py: "tree-sitter-python.wasm"
};
var initPromise2;
var parsers = /* @__PURE__ */ new Map();
var wasmDir;
var loadQueue = Promise.resolve();
function setWasmDir(dir) {
  if (initPromise2 || parsers.size > 0) throw new Error("setWasmDir must be called before the first getParser()");
  wasmDir = dir;
}
function getParser(lang) {
  let p = parsers.get(lang);
  if (!p) {
    p = (async () => {
      const dir = wasmDir;
      initPromise2 ??= dir ? import_web_tree_sitter.default.init({ locateFile: (name2) => join2(dir, name2) }) : import_web_tree_sitter.default.init();
      await initPromise2;
      const wasm = dir ? join2(dir, GRAMMAR_FILES[lang]) : require2.resolve(`tree-sitter-wasms/out/${GRAMMAR_FILES[lang]}`);
      const load = loadQueue.then(() => import_web_tree_sitter.default.Language.load(wasm));
      loadQueue = load.catch(() => void 0);
      const language = await load;
      const parser = new import_web_tree_sitter.default();
      parser.setLanguage(language);
      return parser;
    })();
    parsers.set(lang, p);
  }
  return p;
}

// ../core/src/parse/python.ts
var VERBS = /* @__PURE__ */ new Map([
  ["get", "GET"],
  ["post", "POST"],
  ["put", "PUT"],
  ["patch", "PATCH"],
  ["delete", "DELETE"]
]);
var ROUTER_CTORS = /* @__PURE__ */ new Set(["APIRouter", "FastAPI"]);
var hashOf = (n) => createHash("sha1").update(n.text).digest("hex");
var symbol = (name2, kind, n) => ({
  name: name2,
  kind,
  startLine: n.startPosition.row + 1,
  endLine: n.endPosition.row + 1,
  hash: hashOf(n)
});
function strValue(n) {
  if (!n || n.type !== "string") return null;
  const m = /^([A-Za-z]*)("""|'''|"|')([\s\S]*)$/.exec(n.text);
  if (!m || /f/i.test(m[1])) return null;
  const body2 = m[3];
  return body2.endsWith(m[2]) ? body2.slice(0, body2.length - m[2].length) : null;
}
function definitionOf(n) {
  if (n.type === "decorated_definition") {
    const def = n.childForFieldName("definition");
    if (!def) return null;
    return { outer: n, def, decorators: n.namedChildren.filter((c) => c.type === "decorator") };
  }
  return { outer: n, def: n, decorators: [] };
}
function kwString(args2, key) {
  for (const a of args2) {
    if (a.type === "keyword_argument" && a.childForFieldName("name")?.text === key) {
      return strValue(a.childForFieldName("value"));
    }
  }
  return null;
}
function prefixOf(args2) {
  const present = args2.some((a) => a.type === "keyword_argument" && a.childForFieldName("name")?.text === "prefix");
  const v = kwString(args2, "prefix");
  if (v !== null) return { prefix: v };
  return present ? { prefix: "", prefixUnresolved: true } : { prefix: "" };
}
function callArgs(call) {
  return (call.childForFieldName("arguments")?.namedChildren ?? []).filter((a) => a.type !== "comment");
}
function collectSymbols(root, out2, routes) {
  for (const n of root.namedChildren) {
    const d = definitionOf(n);
    if (!d) continue;
    const name2 = d.def.childForFieldName("name")?.text;
    if (!name2) continue;
    if (d.def.type === "function_definition") {
      out2.push(symbol(name2, "function", d.outer));
      for (const dec of d.decorators) {
        const r2 = routeOf(dec, name2);
        if (r2) routes.push(r2);
      }
    } else if (d.def.type === "class_definition") {
      out2.push(symbol(name2, "class", d.outer));
      for (const m of d.def.childForFieldName("body")?.namedChildren ?? []) {
        const md = definitionOf(m);
        const mName = md?.def.type === "function_definition" ? md.def.childForFieldName("name")?.text : void 0;
        if (md && mName) out2.push(symbol(`${name2}.${mName}`, "method", md.outer));
      }
    }
  }
}
function routeOf(dec, handler) {
  const call = dec.namedChildren[0];
  if (call?.type !== "call") return null;
  const fn = call.childForFieldName("function");
  if (fn?.type !== "attribute") return null;
  const obj = fn.childForFieldName("object");
  const method = VERBS.get(fn.childForFieldName("attribute")?.text ?? "");
  if (!method || obj?.type !== "identifier") return null;
  const args2 = callArgs(call);
  const first = args2.find((a) => a.type !== "keyword_argument");
  const path3 = strValue(first) ?? kwString(args2, "path");
  if (path3 === null) return null;
  return { method, path: path3, routerVar: obj.text, handler, line: dec.startPosition.row + 1 };
}
function importOf(n) {
  const line = n.startPosition.row + 1;
  if (n.type === "import_statement") {
    const out2 = [];
    for (const c of n.namedChildren) {
      if (c.type === "dotted_name") out2.push({ specifier: c.text, names: [c.text.split(".")[0]], line, plain: true });
      else if (c.type === "aliased_import") {
        const nm = c.childForFieldName("name")?.text, al = c.childForFieldName("alias")?.text;
        if (nm) out2.push({ specifier: nm, names: [al ?? nm.split(".")[0]], line, plain: true });
      }
    }
    return out2;
  }
  const mod = n.childForFieldName("module_name");
  if (!mod) return [];
  const names = [];
  let first = true;
  for (const c of n.namedChildren) {
    if (first) {
      first = false;
      continue;
    }
    if (c.type === "dotted_name") names.push(c.text);
    else if (c.type === "aliased_import") {
      const nm = c.childForFieldName("name")?.text, al = c.childForFieldName("alias")?.text;
      if (nm) names.push(al && al !== nm ? `${nm}:${al}` : nm);
    } else if (c.type === "wildcard_import") names.push("*");
  }
  return [{ specifier: mod.text, names: names.length ? names : ["*"], line }];
}
function routerOf(stmt) {
  const asg = stmt.namedChildren[0];
  if (stmt.type !== "expression_statement" || asg?.type !== "assignment") return null;
  const left = asg.childForFieldName("left"), right = asg.childForFieldName("right");
  if (left?.type !== "identifier" || right?.type !== "call") return null;
  const ctor = right.childForFieldName("function");
  const ctorName = ctor?.type === "identifier" ? ctor.text : ctor?.type === "attribute" ? ctor.childForFieldName("attribute")?.text : void 0;
  if (!ctorName || !ROUTER_CTORS.has(ctorName)) return null;
  return { varName: left.text, ...ctorName === "APIRouter" ? prefixOf(callArgs(right)) : { prefix: "", app: true } };
}
function includeOf(call) {
  const fn = call.childForFieldName("function");
  if (fn?.type !== "attribute" || fn.childForFieldName("attribute")?.text !== "include_router") return null;
  const args2 = callArgs(call);
  const target = args2.find((a) => a.type !== "keyword_argument") ?? args2.find((a) => a.type === "keyword_argument" && a.childForFieldName("name")?.text === "router")?.childForFieldName("value");
  if (!target) return null;
  const obj = fn.childForFieldName("object");
  const owner = obj?.type === "identifier" ? obj.text : void 0;
  return { target: target.text, ...prefixOf(args2), line: call.startPosition.row + 1, ...owner ? { owner } : {} };
}
function walk(n, imports, includes) {
  if (n.type === "import_statement" || n.type === "import_from_statement") imports.push(...importOf(n));
  else if (n.type === "call") {
    const inc = includeOf(n);
    if (inc) includes.push(inc);
  }
  for (const c of n.namedChildren) walk(c, imports, includes);
}
async function extractPy(source) {
  const parser = await getParser("py");
  const imports = [];
  const includes = [];
  const routes = [];
  const routers = [];
  const symbols = [];
  let parseError = false;
  let tree;
  try {
    tree = parser.parse(source.replace(/\r\n/g, "\n"));
    parseError = tree.rootNode.hasError;
    collectSymbols(tree.rootNode, symbols, routes);
    for (const stmt of tree.rootNode.namedChildren) {
      const r2 = routerOf(stmt);
      if (r2) routers.push(r2);
    }
    walk(tree.rootNode, imports, includes);
  } catch {
    parseError = true;
  } finally {
    tree?.delete();
  }
  return { parseError, symbols, imports, routes, routers, includes };
}

// ../core/src/parse/typescript.ts
import { createHash as createHash2 } from "node:crypto";
var segmentsOf = (name2) => (name2.replace(/^\$+/, "").match(/[A-Z]?[a-z0-9]+|[A-Z]+(?![a-z])/g) ?? []).map((x) => x.toLowerCase());
var edgeSegmentIn = (name2, wanted) => {
  const segs = segmentsOf(name2);
  return segs.length > 0 && (wanted.has(segs[0]) || wanted.has(segs[segs.length - 1]));
};
var BARE_SEGMENTS = /* @__PURE__ */ new Set(["fetch", "request", "api", "http"]);
var RECEIVER_SEGMENTS = /* @__PURE__ */ new Set(["api", "client", "http", "axios", "ky", "instance"]);
var RECEIVER_DENY_RE = /redis|cache|map|store|storage/i;
function receiverName(n) {
  if (n.type === "identifier" || n.type === "property_identifier") return n.text;
  if (n.type === "member_expression") return n.childForFieldName("property")?.text;
  if (n.type === "parenthesized_expression" || n.type === "await_expression") {
    const inner = n.namedChildren[0];
    return inner ? receiverName(inner) : void 0;
  }
  if (n.type === "call_expression") {
    const f = n.childForFieldName("function");
    if (!f) return void 0;
    if (f.type === "member_expression" && f.childForFieldName("property")?.text === "create") {
      const o = f.childForFieldName("object");
      return o ? receiverName(o) : void 0;
    }
    return receiverName(f);
  }
  return void 0;
}
function isClientReceiver(n) {
  const name2 = receiverName(n);
  if (!name2 || RECEIVER_DENY_RE.test(name2)) return false;
  return name2 === "API" || edgeSegmentIn(name2, RECEIVER_SEGMENTS);
}
var VERBS2 = { get: "GET", post: "POST", put: "PUT", patch: "PATCH", delete: "DELETE" };
function normalizeCallPath(raw) {
  let p = raw;
  while (p.startsWith("${")) {
    const end = p.indexOf("}");
    if (end < 0) break;
    p = p.slice(end + 1);
  }
  p = p.replace(/\$\{[^}]*\}/g, ":param");
  p = p.replace(/[?#].*$/s, "");
  if (p.length > 1) p = p.replace(/\/+$/, "") || "/";
  return p.startsWith("/") ? p : null;
}
var hashOf2 = (n) => createHash2("sha1").update(n.text).digest("hex");
var symbol2 = (name2, kind, n) => ({
  name: name2,
  kind,
  startLine: n.startPosition.row + 1,
  endLine: n.endPosition.row + 1,
  hash: hashOf2(n)
});
var strValue2 = (n) => n.text.slice(1, -1);
function classSymbols(cls, out2) {
  const name2 = cls.childForFieldName("name")?.text;
  if (!name2) return;
  out2.push(symbol2(name2, "class", cls));
  for (const m of cls.childForFieldName("body")?.namedChildren ?? []) {
    const mName = m.type === "method_definition" ? m.childForFieldName("name")?.text : void 0;
    if (mName) out2.push(symbol2(`${name2}.${mName}`, "method", m));
  }
}
function topLevelSymbols(root) {
  const out2 = [];
  for (let n of root.namedChildren) {
    if (n.type === "export_statement") n = n.childForFieldName("declaration") ?? n;
    if (n.type === "function_declaration" || n.type === "generator_function_declaration") {
      const name2 = n.childForFieldName("name")?.text;
      if (name2) out2.push(symbol2(name2, "function", n));
    } else if (n.type === "class_declaration") {
      classSymbols(n, out2);
    } else if (n.type === "lexical_declaration" || n.type === "variable_declaration") {
      for (const d of n.namedChildren) {
        const v = d.childForFieldName("value");
        const name2 = d.childForFieldName("name");
        if (d.type === "variable_declarator" && name2?.type === "identifier" && v && (v.type === "arrow_function" || v.type === "function_expression" || v.type === "function" || v.type === "call_expression" && !["require", "import"].includes(v.childForFieldName("function")?.text ?? "") || v.type === "tagged_template_expression")) {
          out2.push(symbol2(name2.text, "function", n));
        }
      }
    }
  }
  return out2;
}
function importFromStatement(n, source) {
  const specifier = strValue2(source);
  const names = [];
  const clause = n.namedChildren.find((c) => c.type === "import_clause");
  for (const c of clause?.namedChildren ?? []) {
    if (c.type === "identifier") names.push(c.text);
    else if (c.type === "namespace_import") {
      const id = c.namedChildren.find((x) => x.type === "identifier");
      if (id) names.push(id.text);
    } else if (c.type === "named_imports") {
      for (const s of c.namedChildren) {
        if (s.type !== "import_specifier") continue;
        const local2 = s.childForFieldName("alias") ?? s.childForFieldName("name");
        if (local2) names.push(local2.text);
      }
    }
  }
  return { specifier, names: names.length ? names : ["*"], line: n.startPosition.row + 1 };
}
function flattenPath(n) {
  if (n.type === "string") return strValue2(n);
  if (n.type === "template_string") {
    return n.namedChildren.map((c) => c.type === "template_substitution" ? "${\u2026}" : c.text).join("");
  }
  if (n.type === "binary_expression" && n.childForFieldName("operator")?.text === "+") {
    const l = n.childForFieldName("left"), r2 = n.childForFieldName("right");
    if (!l || !r2) return null;
    const lt = flattenPath(l), rt = flattenPath(r2);
    if (lt === null && rt === null) return null;
    return (lt ?? "${\u2026}") + (rt ?? "${\u2026}");
  }
  return null;
}
function methodOption(arg) {
  if (arg?.type !== "object") return void 0;
  for (const p of arg.namedChildren) {
    if (p.type !== "pair") continue;
    const k = p.childForFieldName("key");
    if (!k) continue;
    const key = k.type === "string" ? strValue2(k) : k.text;
    const v = p.childForFieldName("value");
    if (key === "method" && v?.type === "string") return VERBS2[strValue2(v).toLowerCase()];
  }
  return void 0;
}
function httpCallOf(call) {
  let fn = call.childForFieldName("function");
  if (fn?.type === "await_expression") fn = fn.namedChildren[0] ?? null;
  const args2 = call.childForFieldName("arguments")?.namedChildren;
  if (!fn || !args2?.length) return null;
  let prop;
  if (fn.type === "identifier") {
    if (!edgeSegmentIn(fn.text, BARE_SEGMENTS)) return null;
  } else if (fn.type === "member_expression") {
    prop = fn.childForFieldName("property")?.text.toLowerCase();
    const obj = fn.childForFieldName("object");
    const isWindowFetch = prop === "fetch" && obj?.type === "identifier" && (obj.text === "window" || obj.text === "globalThis");
    if (!isWindowFetch && (!prop || !VERBS2[prop] || !obj || !isClientReceiver(obj))) return null;
  } else return null;
  const raw = flattenPath(args2[0]);
  const path3 = raw === null ? null : normalizeCallPath(raw);
  if (path3 === null) return null;
  const method = prop && VERBS2[prop] || methodOption(args2[1]) || "ANY";
  return { method, path: path3, line: call.startPosition.row + 1 };
}
function walk2(n, imports, httpCalls) {
  const src = n.childForFieldName("source");
  if (n.type === "import_statement" && src) {
    imports.push(importFromStatement(n, src));
  } else if (n.type === "export_statement" && src) {
    imports.push({ specifier: strValue2(src), names: ["*"], line: n.startPosition.row + 1 });
  } else if (n.type === "call_expression") {
    const fn = n.childForFieldName("function");
    const first = n.childForFieldName("arguments")?.namedChildren[0];
    if ((fn?.type === "import" || fn?.type === "identifier" && fn.text === "require") && first?.type === "string") {
      imports.push({ specifier: strValue2(first), names: ["*"], line: n.startPosition.row + 1 });
    }
    const hc = httpCallOf(n);
    if (hc) httpCalls.push(hc);
  }
  for (const c of n.namedChildren) walk2(c, imports, httpCalls);
}
async function extractTs(source, lang) {
  const parser = await getParser(lang);
  const imports = [];
  const httpCalls = [];
  let symbols = [];
  let parseError = false;
  let tree;
  try {
    tree = parser.parse(source.replace(/\r\n/g, "\n"));
    parseError = tree.rootNode.hasError;
    symbols = topLevelSymbols(tree.rootNode);
    walk2(tree.rootNode, imports, httpCalls);
  } catch {
    parseError = true;
  } finally {
    tree?.delete();
  }
  return { parseError, symbols, imports, httpCalls };
}

// ../core/src/parse/index.ts
async function parseFile(root, path3) {
  const p = toPosix(path3);
  const lang = detectLang(p);
  if (!lang) return null;
  const source = (await fs3.readFile(join3(root, p), "utf8")).replace(/\r\n/g, "\n");
  const base = { path: p, lang, isTest: isTestFile(p), contentHash: createHash3("sha1").update(source).digest("hex") };
  if (lang === "py") {
    const r3 = await extractPy(source);
    return {
      ...base,
      parseError: r3.parseError,
      symbols: r3.symbols,
      imports: r3.imports,
      routes: r3.routes,
      routers: r3.routers,
      includes: r3.includes,
      httpCalls: []
    };
  }
  const r2 = await extractTs(source, lang);
  return {
    ...base,
    parseError: r2.parseError,
    symbols: r2.symbols,
    imports: r2.imports,
    routes: [],
    routers: [],
    includes: [],
    httpCalls: r2.httpCalls
  };
}

// ../core/src/resolve/typescript.ts
import { promises as fs4 } from "node:fs";
import path from "node:path";

// ../../node_modules/jsonc-parser/lib/esm/impl/scanner.js
function createScanner(text, ignoreTrivia = false) {
  const len = text.length;
  let pos = 0, value = "", tokenOffset = 0, token = 16, lineNumber = 0, lineStartOffset = 0, tokenLineStartOffset = 0, prevTokenLineStartOffset = 0, scanError = 0;
  function scanHexDigits(count, exact) {
    let digits = 0;
    let value2 = 0;
    while (digits < count || !exact) {
      let ch = text.charCodeAt(pos);
      if (ch >= 48 && ch <= 57) {
        value2 = value2 * 16 + ch - 48;
      } else if (ch >= 65 && ch <= 70) {
        value2 = value2 * 16 + ch - 65 + 10;
      } else if (ch >= 97 && ch <= 102) {
        value2 = value2 * 16 + ch - 97 + 10;
      } else {
        break;
      }
      pos++;
      digits++;
    }
    if (digits < count) {
      value2 = -1;
    }
    return value2;
  }
  function setPosition(newPosition) {
    pos = newPosition;
    value = "";
    tokenOffset = 0;
    token = 16;
    scanError = 0;
  }
  function scanNumber() {
    let start2 = pos;
    if (text.charCodeAt(pos) === 48) {
      pos++;
    } else {
      pos++;
      while (pos < text.length && isDigit(text.charCodeAt(pos))) {
        pos++;
      }
    }
    if (pos < text.length && text.charCodeAt(pos) === 46) {
      pos++;
      if (pos < text.length && isDigit(text.charCodeAt(pos))) {
        pos++;
        while (pos < text.length && isDigit(text.charCodeAt(pos))) {
          pos++;
        }
      } else {
        scanError = 3;
        return text.substring(start2, pos);
      }
    }
    let end = pos;
    if (pos < text.length && (text.charCodeAt(pos) === 69 || text.charCodeAt(pos) === 101)) {
      pos++;
      if (pos < text.length && text.charCodeAt(pos) === 43 || text.charCodeAt(pos) === 45) {
        pos++;
      }
      if (pos < text.length && isDigit(text.charCodeAt(pos))) {
        pos++;
        while (pos < text.length && isDigit(text.charCodeAt(pos))) {
          pos++;
        }
        end = pos;
      } else {
        scanError = 3;
      }
    }
    return text.substring(start2, end);
  }
  function scanString() {
    let result = "", start2 = pos;
    while (true) {
      if (pos >= len) {
        result += text.substring(start2, pos);
        scanError = 2;
        break;
      }
      const ch = text.charCodeAt(pos);
      if (ch === 34) {
        result += text.substring(start2, pos);
        pos++;
        break;
      }
      if (ch === 92) {
        result += text.substring(start2, pos);
        pos++;
        if (pos >= len) {
          scanError = 2;
          break;
        }
        const ch2 = text.charCodeAt(pos++);
        switch (ch2) {
          case 34:
            result += '"';
            break;
          case 92:
            result += "\\";
            break;
          case 47:
            result += "/";
            break;
          case 98:
            result += "\b";
            break;
          case 102:
            result += "\f";
            break;
          case 110:
            result += "\n";
            break;
          case 114:
            result += "\r";
            break;
          case 116:
            result += "	";
            break;
          case 117:
            const ch3 = scanHexDigits(4, true);
            if (ch3 >= 0) {
              result += String.fromCharCode(ch3);
            } else {
              scanError = 4;
            }
            break;
          default:
            scanError = 5;
        }
        start2 = pos;
        continue;
      }
      if (ch >= 0 && ch <= 31) {
        if (isLineBreak(ch)) {
          result += text.substring(start2, pos);
          scanError = 2;
          break;
        } else {
          scanError = 6;
        }
      }
      pos++;
    }
    return result;
  }
  function scanNext() {
    value = "";
    scanError = 0;
    tokenOffset = pos;
    lineStartOffset = lineNumber;
    prevTokenLineStartOffset = tokenLineStartOffset;
    if (pos >= len) {
      tokenOffset = len;
      return token = 17;
    }
    let code = text.charCodeAt(pos);
    if (isWhiteSpace(code)) {
      do {
        pos++;
        value += String.fromCharCode(code);
        code = text.charCodeAt(pos);
      } while (isWhiteSpace(code));
      return token = 15;
    }
    if (isLineBreak(code)) {
      pos++;
      value += String.fromCharCode(code);
      if (code === 13 && text.charCodeAt(pos) === 10) {
        pos++;
        value += "\n";
      }
      lineNumber++;
      tokenLineStartOffset = pos;
      return token = 14;
    }
    switch (code) {
      // tokens: []{}:,
      case 123:
        pos++;
        return token = 1;
      case 125:
        pos++;
        return token = 2;
      case 91:
        pos++;
        return token = 3;
      case 93:
        pos++;
        return token = 4;
      case 58:
        pos++;
        return token = 6;
      case 44:
        pos++;
        return token = 5;
      // strings
      case 34:
        pos++;
        value = scanString();
        return token = 10;
      // comments
      case 47:
        const start2 = pos - 1;
        if (text.charCodeAt(pos + 1) === 47) {
          pos += 2;
          while (pos < len) {
            if (isLineBreak(text.charCodeAt(pos))) {
              break;
            }
            pos++;
          }
          value = text.substring(start2, pos);
          return token = 12;
        }
        if (text.charCodeAt(pos + 1) === 42) {
          pos += 2;
          const safeLength = len - 1;
          let commentClosed = false;
          while (pos < safeLength) {
            const ch = text.charCodeAt(pos);
            if (ch === 42 && text.charCodeAt(pos + 1) === 47) {
              pos += 2;
              commentClosed = true;
              break;
            }
            pos++;
            if (isLineBreak(ch)) {
              if (ch === 13 && text.charCodeAt(pos) === 10) {
                pos++;
              }
              lineNumber++;
              tokenLineStartOffset = pos;
            }
          }
          if (!commentClosed) {
            pos++;
            scanError = 1;
          }
          value = text.substring(start2, pos);
          return token = 13;
        }
        value += String.fromCharCode(code);
        pos++;
        return token = 16;
      // numbers
      case 45:
        value += String.fromCharCode(code);
        pos++;
        if (pos === len || !isDigit(text.charCodeAt(pos))) {
          return token = 16;
        }
      // found a minus, followed by a number so
      // we fall through to proceed with scanning
      // numbers
      case 48:
      case 49:
      case 50:
      case 51:
      case 52:
      case 53:
      case 54:
      case 55:
      case 56:
      case 57:
        value += scanNumber();
        return token = 11;
      // literals and unknown symbols
      default:
        while (pos < len && isUnknownContentCharacter(code)) {
          pos++;
          code = text.charCodeAt(pos);
        }
        if (tokenOffset !== pos) {
          value = text.substring(tokenOffset, pos);
          switch (value) {
            case "true":
              return token = 8;
            case "false":
              return token = 9;
            case "null":
              return token = 7;
          }
          return token = 16;
        }
        value += String.fromCharCode(code);
        pos++;
        return token = 16;
    }
  }
  function isUnknownContentCharacter(code) {
    if (isWhiteSpace(code) || isLineBreak(code)) {
      return false;
    }
    switch (code) {
      case 125:
      case 93:
      case 123:
      case 91:
      case 34:
      case 58:
      case 44:
      case 47:
        return false;
    }
    return true;
  }
  function scanNextNonTrivia() {
    let result;
    do {
      result = scanNext();
    } while (result >= 12 && result <= 15);
    return result;
  }
  return {
    setPosition,
    getPosition: () => pos,
    scan: ignoreTrivia ? scanNextNonTrivia : scanNext,
    getToken: () => token,
    getTokenValue: () => value,
    getTokenOffset: () => tokenOffset,
    getTokenLength: () => pos - tokenOffset,
    getTokenStartLine: () => lineStartOffset,
    getTokenStartCharacter: () => tokenOffset - prevTokenLineStartOffset,
    getTokenError: () => scanError
  };
}
function isWhiteSpace(ch) {
  return ch === 32 || ch === 9;
}
function isLineBreak(ch) {
  return ch === 10 || ch === 13;
}
function isDigit(ch) {
  return ch >= 48 && ch <= 57;
}
var CharacterCodes;
(function(CharacterCodes2) {
  CharacterCodes2[CharacterCodes2["lineFeed"] = 10] = "lineFeed";
  CharacterCodes2[CharacterCodes2["carriageReturn"] = 13] = "carriageReturn";
  CharacterCodes2[CharacterCodes2["space"] = 32] = "space";
  CharacterCodes2[CharacterCodes2["_0"] = 48] = "_0";
  CharacterCodes2[CharacterCodes2["_1"] = 49] = "_1";
  CharacterCodes2[CharacterCodes2["_2"] = 50] = "_2";
  CharacterCodes2[CharacterCodes2["_3"] = 51] = "_3";
  CharacterCodes2[CharacterCodes2["_4"] = 52] = "_4";
  CharacterCodes2[CharacterCodes2["_5"] = 53] = "_5";
  CharacterCodes2[CharacterCodes2["_6"] = 54] = "_6";
  CharacterCodes2[CharacterCodes2["_7"] = 55] = "_7";
  CharacterCodes2[CharacterCodes2["_8"] = 56] = "_8";
  CharacterCodes2[CharacterCodes2["_9"] = 57] = "_9";
  CharacterCodes2[CharacterCodes2["a"] = 97] = "a";
  CharacterCodes2[CharacterCodes2["b"] = 98] = "b";
  CharacterCodes2[CharacterCodes2["c"] = 99] = "c";
  CharacterCodes2[CharacterCodes2["d"] = 100] = "d";
  CharacterCodes2[CharacterCodes2["e"] = 101] = "e";
  CharacterCodes2[CharacterCodes2["f"] = 102] = "f";
  CharacterCodes2[CharacterCodes2["g"] = 103] = "g";
  CharacterCodes2[CharacterCodes2["h"] = 104] = "h";
  CharacterCodes2[CharacterCodes2["i"] = 105] = "i";
  CharacterCodes2[CharacterCodes2["j"] = 106] = "j";
  CharacterCodes2[CharacterCodes2["k"] = 107] = "k";
  CharacterCodes2[CharacterCodes2["l"] = 108] = "l";
  CharacterCodes2[CharacterCodes2["m"] = 109] = "m";
  CharacterCodes2[CharacterCodes2["n"] = 110] = "n";
  CharacterCodes2[CharacterCodes2["o"] = 111] = "o";
  CharacterCodes2[CharacterCodes2["p"] = 112] = "p";
  CharacterCodes2[CharacterCodes2["q"] = 113] = "q";
  CharacterCodes2[CharacterCodes2["r"] = 114] = "r";
  CharacterCodes2[CharacterCodes2["s"] = 115] = "s";
  CharacterCodes2[CharacterCodes2["t"] = 116] = "t";
  CharacterCodes2[CharacterCodes2["u"] = 117] = "u";
  CharacterCodes2[CharacterCodes2["v"] = 118] = "v";
  CharacterCodes2[CharacterCodes2["w"] = 119] = "w";
  CharacterCodes2[CharacterCodes2["x"] = 120] = "x";
  CharacterCodes2[CharacterCodes2["y"] = 121] = "y";
  CharacterCodes2[CharacterCodes2["z"] = 122] = "z";
  CharacterCodes2[CharacterCodes2["A"] = 65] = "A";
  CharacterCodes2[CharacterCodes2["B"] = 66] = "B";
  CharacterCodes2[CharacterCodes2["C"] = 67] = "C";
  CharacterCodes2[CharacterCodes2["D"] = 68] = "D";
  CharacterCodes2[CharacterCodes2["E"] = 69] = "E";
  CharacterCodes2[CharacterCodes2["F"] = 70] = "F";
  CharacterCodes2[CharacterCodes2["G"] = 71] = "G";
  CharacterCodes2[CharacterCodes2["H"] = 72] = "H";
  CharacterCodes2[CharacterCodes2["I"] = 73] = "I";
  CharacterCodes2[CharacterCodes2["J"] = 74] = "J";
  CharacterCodes2[CharacterCodes2["K"] = 75] = "K";
  CharacterCodes2[CharacterCodes2["L"] = 76] = "L";
  CharacterCodes2[CharacterCodes2["M"] = 77] = "M";
  CharacterCodes2[CharacterCodes2["N"] = 78] = "N";
  CharacterCodes2[CharacterCodes2["O"] = 79] = "O";
  CharacterCodes2[CharacterCodes2["P"] = 80] = "P";
  CharacterCodes2[CharacterCodes2["Q"] = 81] = "Q";
  CharacterCodes2[CharacterCodes2["R"] = 82] = "R";
  CharacterCodes2[CharacterCodes2["S"] = 83] = "S";
  CharacterCodes2[CharacterCodes2["T"] = 84] = "T";
  CharacterCodes2[CharacterCodes2["U"] = 85] = "U";
  CharacterCodes2[CharacterCodes2["V"] = 86] = "V";
  CharacterCodes2[CharacterCodes2["W"] = 87] = "W";
  CharacterCodes2[CharacterCodes2["X"] = 88] = "X";
  CharacterCodes2[CharacterCodes2["Y"] = 89] = "Y";
  CharacterCodes2[CharacterCodes2["Z"] = 90] = "Z";
  CharacterCodes2[CharacterCodes2["asterisk"] = 42] = "asterisk";
  CharacterCodes2[CharacterCodes2["backslash"] = 92] = "backslash";
  CharacterCodes2[CharacterCodes2["closeBrace"] = 125] = "closeBrace";
  CharacterCodes2[CharacterCodes2["closeBracket"] = 93] = "closeBracket";
  CharacterCodes2[CharacterCodes2["colon"] = 58] = "colon";
  CharacterCodes2[CharacterCodes2["comma"] = 44] = "comma";
  CharacterCodes2[CharacterCodes2["dot"] = 46] = "dot";
  CharacterCodes2[CharacterCodes2["doubleQuote"] = 34] = "doubleQuote";
  CharacterCodes2[CharacterCodes2["minus"] = 45] = "minus";
  CharacterCodes2[CharacterCodes2["openBrace"] = 123] = "openBrace";
  CharacterCodes2[CharacterCodes2["openBracket"] = 91] = "openBracket";
  CharacterCodes2[CharacterCodes2["plus"] = 43] = "plus";
  CharacterCodes2[CharacterCodes2["slash"] = 47] = "slash";
  CharacterCodes2[CharacterCodes2["formFeed"] = 12] = "formFeed";
  CharacterCodes2[CharacterCodes2["tab"] = 9] = "tab";
})(CharacterCodes || (CharacterCodes = {}));

// ../../node_modules/jsonc-parser/lib/esm/impl/string-intern.js
var cachedSpaces = new Array(20).fill(0).map((_, index) => {
  return " ".repeat(index);
});
var maxCachedValues = 200;
var cachedBreakLinesWithSpaces = {
  " ": {
    "\n": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\n" + " ".repeat(index);
    }),
    "\r": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\r" + " ".repeat(index);
    }),
    "\r\n": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\r\n" + " ".repeat(index);
    })
  },
  "	": {
    "\n": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\n" + "	".repeat(index);
    }),
    "\r": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\r" + "	".repeat(index);
    }),
    "\r\n": new Array(maxCachedValues).fill(0).map((_, index) => {
      return "\r\n" + "	".repeat(index);
    })
  }
};

// ../../node_modules/jsonc-parser/lib/esm/impl/parser.js
var ParseOptions;
(function(ParseOptions2) {
  ParseOptions2.DEFAULT = {
    allowTrailingComma: false
  };
})(ParseOptions || (ParseOptions = {}));
function parse(text, errors = [], options = ParseOptions.DEFAULT) {
  let currentProperty = null;
  let currentParent = [];
  const previousParents = [];
  function onValue(value) {
    if (Array.isArray(currentParent)) {
      currentParent.push(value);
    } else if (currentProperty !== null) {
      currentParent[currentProperty] = value;
    }
  }
  const visitor = {
    onObjectBegin: () => {
      const object = {};
      onValue(object);
      previousParents.push(currentParent);
      currentParent = object;
      currentProperty = null;
    },
    onObjectProperty: (name2) => {
      currentProperty = name2;
    },
    onObjectEnd: () => {
      currentParent = previousParents.pop();
    },
    onArrayBegin: () => {
      const array = [];
      onValue(array);
      previousParents.push(currentParent);
      currentParent = array;
      currentProperty = null;
    },
    onArrayEnd: () => {
      currentParent = previousParents.pop();
    },
    onLiteralValue: onValue,
    onError: (error, offset, length) => {
      errors.push({ error, offset, length });
    }
  };
  visit(text, visitor, options);
  return currentParent[0];
}
function visit(text, visitor, options = ParseOptions.DEFAULT) {
  const _scanner = createScanner(text, false);
  const _jsonPath = [];
  let suppressedCallbacks = 0;
  function toNoArgVisit(visitFunction) {
    return visitFunction ? () => suppressedCallbacks === 0 && visitFunction(_scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter()) : () => true;
  }
  function toOneArgVisit(visitFunction) {
    return visitFunction ? (arg) => suppressedCallbacks === 0 && visitFunction(arg, _scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter()) : () => true;
  }
  function toOneArgVisitWithPath(visitFunction) {
    return visitFunction ? (arg) => suppressedCallbacks === 0 && visitFunction(arg, _scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter(), () => _jsonPath.slice()) : () => true;
  }
  function toBeginVisit(visitFunction) {
    return visitFunction ? () => {
      if (suppressedCallbacks > 0) {
        suppressedCallbacks++;
      } else {
        let cbReturn = visitFunction(_scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter(), () => _jsonPath.slice());
        if (cbReturn === false) {
          suppressedCallbacks = 1;
        }
      }
    } : () => true;
  }
  function toEndVisit(visitFunction) {
    return visitFunction ? () => {
      if (suppressedCallbacks > 0) {
        suppressedCallbacks--;
      }
      if (suppressedCallbacks === 0) {
        visitFunction(_scanner.getTokenOffset(), _scanner.getTokenLength(), _scanner.getTokenStartLine(), _scanner.getTokenStartCharacter());
      }
    } : () => true;
  }
  const onObjectBegin = toBeginVisit(visitor.onObjectBegin), onObjectProperty = toOneArgVisitWithPath(visitor.onObjectProperty), onObjectEnd = toEndVisit(visitor.onObjectEnd), onArrayBegin = toBeginVisit(visitor.onArrayBegin), onArrayEnd = toEndVisit(visitor.onArrayEnd), onLiteralValue = toOneArgVisitWithPath(visitor.onLiteralValue), onSeparator = toOneArgVisit(visitor.onSeparator), onComment = toNoArgVisit(visitor.onComment), onError = toOneArgVisit(visitor.onError);
  const disallowComments = options && options.disallowComments;
  const allowTrailingComma = options && options.allowTrailingComma;
  function scanNext() {
    while (true) {
      const token = _scanner.scan();
      switch (_scanner.getTokenError()) {
        case 4:
          handleError(
            14
            /* ParseErrorCode.InvalidUnicode */
          );
          break;
        case 5:
          handleError(
            15
            /* ParseErrorCode.InvalidEscapeCharacter */
          );
          break;
        case 3:
          handleError(
            13
            /* ParseErrorCode.UnexpectedEndOfNumber */
          );
          break;
        case 1:
          if (!disallowComments) {
            handleError(
              11
              /* ParseErrorCode.UnexpectedEndOfComment */
            );
          }
          break;
        case 2:
          handleError(
            12
            /* ParseErrorCode.UnexpectedEndOfString */
          );
          break;
        case 6:
          handleError(
            16
            /* ParseErrorCode.InvalidCharacter */
          );
          break;
      }
      switch (token) {
        case 12:
        case 13:
          if (disallowComments) {
            handleError(
              10
              /* ParseErrorCode.InvalidCommentToken */
            );
          } else {
            onComment();
          }
          break;
        case 16:
          handleError(
            1
            /* ParseErrorCode.InvalidSymbol */
          );
          break;
        case 15:
        case 14:
          break;
        default:
          return token;
      }
    }
  }
  function handleError(error, skipUntilAfter = [], skipUntil = []) {
    onError(error);
    if (skipUntilAfter.length + skipUntil.length > 0) {
      let token = _scanner.getToken();
      while (token !== 17) {
        if (skipUntilAfter.indexOf(token) !== -1) {
          scanNext();
          break;
        } else if (skipUntil.indexOf(token) !== -1) {
          break;
        }
        token = scanNext();
      }
    }
  }
  function parseString(isValue) {
    const value = _scanner.getTokenValue();
    if (isValue) {
      onLiteralValue(value);
    } else {
      onObjectProperty(value);
      _jsonPath.push(value);
    }
    scanNext();
    return true;
  }
  function parseLiteral() {
    switch (_scanner.getToken()) {
      case 11:
        const tokenValue = _scanner.getTokenValue();
        let value = Number(tokenValue);
        if (isNaN(value)) {
          handleError(
            2
            /* ParseErrorCode.InvalidNumberFormat */
          );
          value = 0;
        }
        onLiteralValue(value);
        break;
      case 7:
        onLiteralValue(null);
        break;
      case 8:
        onLiteralValue(true);
        break;
      case 9:
        onLiteralValue(false);
        break;
      default:
        return false;
    }
    scanNext();
    return true;
  }
  function parseProperty() {
    if (_scanner.getToken() !== 10) {
      handleError(3, [], [
        2,
        5
        /* SyntaxKind.CommaToken */
      ]);
      return false;
    }
    parseString(false);
    if (_scanner.getToken() === 6) {
      onSeparator(":");
      scanNext();
      if (!parseValue()) {
        handleError(4, [], [
          2,
          5
          /* SyntaxKind.CommaToken */
        ]);
      }
    } else {
      handleError(5, [], [
        2,
        5
        /* SyntaxKind.CommaToken */
      ]);
    }
    _jsonPath.pop();
    return true;
  }
  function parseObject() {
    onObjectBegin();
    scanNext();
    let needsComma = false;
    while (_scanner.getToken() !== 2 && _scanner.getToken() !== 17) {
      if (_scanner.getToken() === 5) {
        if (!needsComma) {
          handleError(4, [], []);
        }
        onSeparator(",");
        scanNext();
        if (_scanner.getToken() === 2 && allowTrailingComma) {
          break;
        }
      } else if (needsComma) {
        handleError(6, [], []);
      }
      if (!parseProperty()) {
        handleError(4, [], [
          2,
          5
          /* SyntaxKind.CommaToken */
        ]);
      }
      needsComma = true;
    }
    onObjectEnd();
    if (_scanner.getToken() !== 2) {
      handleError(7, [
        2
        /* SyntaxKind.CloseBraceToken */
      ], []);
    } else {
      scanNext();
    }
    return true;
  }
  function parseArray() {
    onArrayBegin();
    scanNext();
    let isFirstElement = true;
    let needsComma = false;
    while (_scanner.getToken() !== 4 && _scanner.getToken() !== 17) {
      if (_scanner.getToken() === 5) {
        if (!needsComma) {
          handleError(4, [], []);
        }
        onSeparator(",");
        scanNext();
        if (_scanner.getToken() === 4 && allowTrailingComma) {
          break;
        }
      } else if (needsComma) {
        handleError(6, [], []);
      }
      if (isFirstElement) {
        _jsonPath.push(0);
        isFirstElement = false;
      } else {
        _jsonPath[_jsonPath.length - 1]++;
      }
      if (!parseValue()) {
        handleError(4, [], [
          4,
          5
          /* SyntaxKind.CommaToken */
        ]);
      }
      needsComma = true;
    }
    onArrayEnd();
    if (!isFirstElement) {
      _jsonPath.pop();
    }
    if (_scanner.getToken() !== 4) {
      handleError(8, [
        4
        /* SyntaxKind.CloseBracketToken */
      ], []);
    } else {
      scanNext();
    }
    return true;
  }
  function parseValue() {
    switch (_scanner.getToken()) {
      case 3:
        return parseArray();
      case 1:
        return parseObject();
      case 10:
        return parseString(true);
      default:
        return parseLiteral();
    }
  }
  scanNext();
  if (_scanner.getToken() === 17) {
    if (options.allowEmptyContent) {
      return true;
    }
    handleError(4, [], []);
    return false;
  }
  if (!parseValue()) {
    handleError(4, [], []);
    return false;
  }
  if (_scanner.getToken() !== 17) {
    handleError(9, [], []);
  }
  return true;
}

// ../../node_modules/jsonc-parser/lib/esm/main.js
var ScanError;
(function(ScanError2) {
  ScanError2[ScanError2["None"] = 0] = "None";
  ScanError2[ScanError2["UnexpectedEndOfComment"] = 1] = "UnexpectedEndOfComment";
  ScanError2[ScanError2["UnexpectedEndOfString"] = 2] = "UnexpectedEndOfString";
  ScanError2[ScanError2["UnexpectedEndOfNumber"] = 3] = "UnexpectedEndOfNumber";
  ScanError2[ScanError2["InvalidUnicode"] = 4] = "InvalidUnicode";
  ScanError2[ScanError2["InvalidEscapeCharacter"] = 5] = "InvalidEscapeCharacter";
  ScanError2[ScanError2["InvalidCharacter"] = 6] = "InvalidCharacter";
})(ScanError || (ScanError = {}));
var SyntaxKind;
(function(SyntaxKind2) {
  SyntaxKind2[SyntaxKind2["OpenBraceToken"] = 1] = "OpenBraceToken";
  SyntaxKind2[SyntaxKind2["CloseBraceToken"] = 2] = "CloseBraceToken";
  SyntaxKind2[SyntaxKind2["OpenBracketToken"] = 3] = "OpenBracketToken";
  SyntaxKind2[SyntaxKind2["CloseBracketToken"] = 4] = "CloseBracketToken";
  SyntaxKind2[SyntaxKind2["CommaToken"] = 5] = "CommaToken";
  SyntaxKind2[SyntaxKind2["ColonToken"] = 6] = "ColonToken";
  SyntaxKind2[SyntaxKind2["NullKeyword"] = 7] = "NullKeyword";
  SyntaxKind2[SyntaxKind2["TrueKeyword"] = 8] = "TrueKeyword";
  SyntaxKind2[SyntaxKind2["FalseKeyword"] = 9] = "FalseKeyword";
  SyntaxKind2[SyntaxKind2["StringLiteral"] = 10] = "StringLiteral";
  SyntaxKind2[SyntaxKind2["NumericLiteral"] = 11] = "NumericLiteral";
  SyntaxKind2[SyntaxKind2["LineCommentTrivia"] = 12] = "LineCommentTrivia";
  SyntaxKind2[SyntaxKind2["BlockCommentTrivia"] = 13] = "BlockCommentTrivia";
  SyntaxKind2[SyntaxKind2["LineBreakTrivia"] = 14] = "LineBreakTrivia";
  SyntaxKind2[SyntaxKind2["Trivia"] = 15] = "Trivia";
  SyntaxKind2[SyntaxKind2["Unknown"] = 16] = "Unknown";
  SyntaxKind2[SyntaxKind2["EOF"] = 17] = "EOF";
})(SyntaxKind || (SyntaxKind = {}));
var parse2 = parse;
var ParseErrorCode;
(function(ParseErrorCode2) {
  ParseErrorCode2[ParseErrorCode2["InvalidSymbol"] = 1] = "InvalidSymbol";
  ParseErrorCode2[ParseErrorCode2["InvalidNumberFormat"] = 2] = "InvalidNumberFormat";
  ParseErrorCode2[ParseErrorCode2["PropertyNameExpected"] = 3] = "PropertyNameExpected";
  ParseErrorCode2[ParseErrorCode2["ValueExpected"] = 4] = "ValueExpected";
  ParseErrorCode2[ParseErrorCode2["ColonExpected"] = 5] = "ColonExpected";
  ParseErrorCode2[ParseErrorCode2["CommaExpected"] = 6] = "CommaExpected";
  ParseErrorCode2[ParseErrorCode2["CloseBraceExpected"] = 7] = "CloseBraceExpected";
  ParseErrorCode2[ParseErrorCode2["CloseBracketExpected"] = 8] = "CloseBracketExpected";
  ParseErrorCode2[ParseErrorCode2["EndOfFileExpected"] = 9] = "EndOfFileExpected";
  ParseErrorCode2[ParseErrorCode2["InvalidCommentToken"] = 10] = "InvalidCommentToken";
  ParseErrorCode2[ParseErrorCode2["UnexpectedEndOfComment"] = 11] = "UnexpectedEndOfComment";
  ParseErrorCode2[ParseErrorCode2["UnexpectedEndOfString"] = 12] = "UnexpectedEndOfString";
  ParseErrorCode2[ParseErrorCode2["UnexpectedEndOfNumber"] = 13] = "UnexpectedEndOfNumber";
  ParseErrorCode2[ParseErrorCode2["InvalidUnicode"] = 14] = "InvalidUnicode";
  ParseErrorCode2[ParseErrorCode2["InvalidEscapeCharacter"] = 15] = "InvalidEscapeCharacter";
  ParseErrorCode2[ParseErrorCode2["InvalidCharacter"] = 16] = "InvalidCharacter";
})(ParseErrorCode || (ParseErrorCode = {}));

// ../core/src/resolve/typescript.ts
var EXTS2 = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"];
var CONFIG_NAMES = ["tsconfig.json", "jsconfig.json"];
var abs = (root, rel) => path.join(root, ...rel.split("/"));
async function readJson(root, rel) {
  try {
    const text = await fs4.readFile(abs(root, rel), "utf8");
    const v = parse2(text, [], { allowTrailingComma: true });
    return v && typeof v === "object" ? v : void 0;
  } catch {
    return void 0;
  }
}
async function exists(root, rel) {
  try {
    return (await fs4.stat(abs(root, rel))).isFile();
  } catch {
    return false;
  }
}
async function loadConfig(root, rel, depth = 0) {
  if (depth > 10) return void 0;
  const json2 = await readJson(root, rel);
  if (!json2) return void 0;
  const dir = path.posix.dirname(rel);
  let out2 = { pathsBase: dir };
  const ext = json2.extends;
  const exts = Array.isArray(ext) ? ext : ext === void 0 ? [] : [ext];
  for (const e of exts) {
    if (typeof e !== "string" || !(e.startsWith("./") || e.startsWith("../"))) continue;
    let target = path.posix.normalize(path.posix.join(dir, e));
    if (!target.endsWith(".json")) target += ".json";
    const parent = await loadConfig(root, target, depth + 1);
    if (parent) out2 = { ...out2, ...parent };
  }
  const co = json2.compilerOptions;
  if (co && typeof co === "object") {
    if (typeof co.baseUrl === "string") out2.baseUrl = path.posix.normalize(path.posix.join(dir, co.baseUrl));
    if (co.paths && typeof co.paths === "object") {
      out2.paths = co.paths;
      out2.pathsBase = dir;
    }
  }
  return out2;
}
async function createTsResolver(root, files) {
  const dirConfig = /* @__PURE__ */ new Map();
  const loaded = /* @__PURE__ */ new Map();
  const dirs = /* @__PURE__ */ new Set();
  for (const f of files) dirs.add(path.posix.dirname(f));
  const lookup = async (dir) => {
    const cached = dirConfig.get(dir);
    if (cached !== void 0) return cached;
    let result = null;
    let found = false;
    for (const n of CONFIG_NAMES) {
      const rel = dir === "." ? n : `${dir}/${n}`;
      if (await exists(root, rel)) {
        if (!loaded.has(rel)) loaded.set(rel, await loadConfig(root, rel));
        result = loaded.get(rel) ?? null;
        found = true;
        break;
      }
    }
    if (!found && dir !== ".") result = await lookup(path.posix.dirname(dir));
    dirConfig.set(dir, result);
    return result;
  };
  for (const d of dirs) {
    try {
      await lookup(d);
    } catch {
      dirConfig.set(d, null);
    }
  }
  const findFile = (base) => {
    base = path.posix.normalize(base);
    if (base.startsWith("../") || base === "..") return void 0;
    const cands = [base, ...EXTS2.map((e) => base + e), ...EXTS2.map((e) => `${base}/index${e}`)];
    const m = /\.(js|jsx|mjs|cjs)$/.exec(base);
    if (m) {
      const stem = base.slice(0, -m[0].length);
      cands.push(stem + ".ts", stem + ".tsx");
    }
    return cands.find((c) => files.has(c));
  };
  const resolveSpec = (fromPath, spec) => {
    const fromDir = path.posix.dirname(fromPath);
    if (spec === "." || spec === ".." || spec.startsWith("./") || spec.startsWith("../")) {
      return findFile(path.posix.join(fromDir, spec));
    }
    const cfg = dirConfig.get(fromDir) ?? null;
    if (!cfg) return void 0;
    if (cfg.paths) {
      const base = cfg.baseUrl ?? cfg.pathsBase;
      let best;
      for (const [pat, targets] of Object.entries(cfg.paths)) {
        if (!Array.isArray(targets)) continue;
        const star = pat.indexOf("*");
        if (star === -1) {
          if (pat === spec) {
            best = { prefix: pat, suffix: "", targets, star: false };
            break;
          }
          continue;
        }
        const prefix = pat.slice(0, star), suffix = pat.slice(star + 1);
        if (spec.length >= prefix.length + suffix.length && spec.startsWith(prefix) && spec.endsWith(suffix)) {
          if (!best || prefix.length > best.prefix.length) best = { prefix, suffix, targets, star: true };
        }
      }
      if (best) {
        const mid = best.star ? spec.slice(best.prefix.length, spec.length - best.suffix.length) : "";
        for (const t of best.targets) {
          if (typeof t !== "string") continue;
          const hit = findFile(path.posix.join(base, t.replace("*", mid)));
          if (hit) return hit;
        }
        return void 0;
      }
    }
    if (cfg.baseUrl !== void 0) return findFile(path.posix.join(cfg.baseUrl, spec));
    return void 0;
  };
  return (fromPath, imp) => {
    try {
      if (typeof imp?.specifier !== "string" || !imp.specifier || !Array.isArray(imp.names)) return [];
      const hit = resolveSpec(fromPath, imp.specifier);
      if (!hit) return [];
      return imp.names.map((n) => ({ localName: n, path: hit }));
    } catch {
      return [];
    }
  };
}

// ../core/src/resolve/python.ts
import { existsSync as existsSync2 } from "node:fs";
import path2 from "node:path";
var MARKERS = ["pyproject.toml", "setup.py", "requirements.txt", "main.py"];
function createPyResolver(root, files) {
  const dirs = /* @__PURE__ */ new Set(["."]);
  for (const f of files) {
    if (!f.endsWith(".py")) continue;
    let d = path2.posix.dirname(f);
    while (d !== "." && d !== "/" && !dirs.has(d)) {
      dirs.add(d);
      d = path2.posix.dirname(d);
    }
  }
  const roots = ["."];
  for (const d of [...dirs].sort()) {
    if (d === ".") continue;
    try {
      if (MARKERS.some((m) => existsSync2(path2.join(root, ...d.split("/"), m)))) roots.push(d);
    } catch {
    }
  }
  const joinp = (...p) => path2.posix.join(...p.filter((x) => x && x !== "."));
  const moduleFile = (base, parts2) => {
    const p = joinp(base, ...parts2);
    if (!p) return files.has("__init__.py") ? "__init__.py" : void 0;
    if (files.has(p + "/__init__.py")) return p + "/__init__.py";
    if (parts2.length && files.has(p + ".py")) return p + ".py";
    return void 0;
  };
  const basesFor = (fromPath, spec) => {
    const m = /^(\.*)(.*)$/.exec(spec);
    if (!m) return void 0;
    const dots = m[1].length;
    const rest = m[2] ? m[2].split(".") : [];
    if (rest.some((s) => !s)) return void 0;
    if (dots === 0) {
      if (!rest.length) return void 0;
      const from = path2.posix.dirname(fromPath);
      const anc = roots.filter((r2) => r2 === "." || from === r2 || from.startsWith(r2 + "/"));
      anc.sort((a, b) => b.length - a.length);
      return { bases: anc, parts: rest };
    }
    let base = path2.posix.dirname(fromPath);
    for (let i2 = 1; i2 < dots; i2++) {
      if (base === ".") return void 0;
      base = path2.posix.dirname(base);
    }
    return { bases: [base], parts: rest };
  };
  return (fromPath, imp) => {
    try {
      if (typeof imp?.specifier !== "string" || !imp.specifier || !Array.isArray(imp.names)) return [];
      const b = basesFor(fromPath, imp.specifier);
      if (!b) return [];
      const out2 = [];
      const plain = imp.plain === true;
      for (const raw of imp.names) {
        if (typeof raw !== "string") continue;
        const i2 = raw.indexOf(":");
        const imported = i2 === -1 ? raw : raw.slice(0, i2);
        const local2 = i2 === -1 ? raw : raw.slice(i2 + 1);
        let hit;
        for (const base of b.bases) {
          if (!plain && imported !== "*" && /^\w+$/.test(imported)) hit = moduleFile(base, [...b.parts, imported]);
          if (!hit && (b.parts.length || base !== ".")) hit = moduleFile(base, b.parts);
          if (hit) break;
        }
        if (hit) out2.push({ localName: plain && imp.specifier.includes(".") && local2 === imp.specifier.split(".")[0] ? imp.specifier : local2, path: hit });
      }
      return out2;
    } catch {
      return [];
    }
  };
}

// ../core/src/calls.ts
var keyOf = (file, v) => `${file}\0${v}`;
function joinPaths(...parts2) {
  const segs = [];
  for (const p of parts2) for (const s of (p ?? "").split("/")) if (s) segs.push(s);
  return "/" + segs.join("/");
}
function safe(fn, dflt) {
  try {
    return fn();
  } catch {
    return dflt;
  }
}
var isImportedName = (f, name2) => (f.imports ?? []).some((imp) => imp.names.some((n) => (n.includes(":") ? n.split(":")[1] : n) === name2));
function routeTable(allFiles, resolve4) {
  const files = allFiles.filter((f) => !f.isTest);
  const decls = /* @__PURE__ */ new Map();
  const declsByFile = /* @__PURE__ */ new Map();
  for (const f of files) {
    for (const r2 of f.routers ?? []) {
      decls.set(keyOf(f.path, r2.varName), r2);
      (declsByFile.get(f.path) ?? declsByFile.set(f.path, []).get(f.path)).push(r2);
    }
  }
  const resolveImp = (from, imp) => safe(() => resolve4(from, imp), []);
  const bind = (f, target) => {
    const segs = target.split(".");
    if (segs.some((s) => !s)) return void 0;
    if (segs.length === 1) {
      const y = segs[0];
      if (decls.has(keyOf(f.path, y))) return keyOf(f.path, y);
      for (const imp of f.imports ?? []) {
        for (const n of imp.names) {
          const [imported, local2] = n.includes(":") ? n.split(":") : [n, n];
          if (local2 !== y) continue;
          const hit = resolveImp(f.path, { ...imp, names: [n] }).find((r2) => r2.localName === y);
          if (!hit) continue;
          if (decls.has(keyOf(hit.path, imported))) return keyOf(hit.path, imported);
          return void 0;
        }
      }
      return void 0;
    }
    const varName = segs[segs.length - 1];
    const head = segs.slice(0, -1).join(".");
    let best;
    for (const imp of f.imports ?? []) {
      for (const r2 of resolveImp(f.path, imp)) {
        if (r2.localName === head && (!best || r2.localName.length > best.localName.length)) best = r2;
      }
    }
    return best && decls.has(keyOf(best.path, varName)) ? keyOf(best.path, varName) : void 0;
  };
  const incoming = /* @__PURE__ */ new Map();
  let allIncludesBound = true;
  for (const f of files) {
    for (const inc of f.includes ?? []) {
      const k = safe(() => bind(f, inc.target), void 0);
      if (!k) {
        allIncludesBound = false;
        continue;
      }
      (incoming.get(k) ?? incoming.set(k, []).get(k)).push({ prefix: inc.prefix ?? "", unresolved: !!inc.prefixUnresolved, fromFile: f.path, owner: inc.owner });
    }
  }
  const prefixesOf = (key, stack) => {
    if (stack.has(key)) return [];
    const decl = decls.get(key);
    if (!decl || decl.prefixUnresolved) return [];
    stack.add(key);
    const own = decl.prefix ?? "";
    const inc = incoming.get(key) ?? [];
    const out2 = /* @__PURE__ */ new Set();
    if (decl.app || !inc.length && allIncludesBound) out2.add(joinPaths(own));
    if (!decl.app) for (const b of inc) {
      if (b.unresolved) continue;
      if (!b.owner) continue;
      const pk = keyOf(b.fromFile, b.owner);
      if (pk === key) continue;
      let bases;
      if (decls.has(pk)) {
        if (stack.has(pk)) continue;
        bases = prefixesOf(pk, stack);
      } else bases = [];
      for (const base of bases) out2.add(joinPaths(base, b.prefix, own));
    }
    stack.delete(key);
    return [...out2];
  };
  const seen = /* @__PURE__ */ new Set();
  const table = [];
  for (const f of files) {
    for (const r2 of f.routes ?? []) {
      let key = keyOf(f.path, r2.routerVar);
      let prefixes;
      if (!decls.has(key)) key = isImportedName(f, r2.routerVar) ? safe(() => bind(f, r2.routerVar), void 0) : void 0;
      if (key) prefixes = safe(() => prefixesOf(key, /* @__PURE__ */ new Set()), []);
      else prefixes = [];
      for (const p of prefixes) {
        const path3 = joinPaths(p, r2.path);
        const id = `${r2.method} ${path3} ${f.path}`;
        if (seen.has(id)) continue;
        seen.add(id);
        table.push({ method: r2.method, path: path3, file: f.path, handler: r2.handler });
      }
    }
  }
  return table;
}
function segMatch(call, route) {
  const a = call.split("/").filter(Boolean);
  const b = route.split("/").filter(Boolean);
  if (a.length !== b.length) return false;
  return a.every((s, i2) => s === b[i2] || s === ":param" || b[i2].startsWith("{") && b[i2].endsWith("}"));
}
function matchCalls(allFiles, resolve4) {
  const files = allFiles.filter((f) => !f.isTest);
  const table = safe(() => routeTable(files, resolve4), []);
  const find = (method, path3) => table.filter((r2) => (method === "ANY" || r2.method === method) && segMatch(path3, r2.path));
  const edges = [];
  const seen = /* @__PURE__ */ new Set();
  for (const f of files) {
    for (const c of f.httpCalls ?? []) {
      let hits = find(c.method, c.path);
      if (!hits.length && c.path.startsWith("/api/")) hits = find(c.method, c.path.slice(4));
      if (!hits.length) continue;
      if (new Set(hits.map((h) => h.file)).size > 1) continue;
      if (new Set(hits.map((h) => h.path)).size > 1) continue;
      const perMethod = /* @__PURE__ */ new Map();
      for (const h of hits) perMethod.set(h.method, (perMethod.get(h.method) ?? 0) + 1);
      if ([...perMethod.values()].some((n) => n > 1)) continue;
      for (const h of hits) {
        const detail = `${h.method} ${h.path}`;
        const id = `${f.path}\0${h.file}\0${detail}`;
        if (seen.has(id)) continue;
        seen.add(id);
        edges.push({ from: f.path, to: h.file, kind: "call", exact: true, detail });
      }
    }
  }
  return edges;
}

// ../core/src/indexer.ts
var CONCURRENCY = 8;
async function safeParse(root, path3) {
  try {
    return await parseFile(root, path3);
  } catch {
    return null;
  }
}
async function parseMany(root, paths) {
  const out2 = new Array(paths.length).fill(null);
  let next = 0;
  const worker = async () => {
    for (; ; ) {
      const i2 = next++;
      if (i2 >= paths.length) return;
      out2[i2] = await safeParse(root, paths[i2]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, paths.length) }, worker));
  return out2;
}
var cmp = (a, b) => {
  const x = a ?? "", y = b ?? "";
  return x < y ? -1 : x > y ? 1 : 0;
};
async function computeEdges(root, files) {
  const paths = Object.keys(files);
  const set = new Set(paths);
  const tsR = await createTsResolver(root, set);
  const pyR = createPyResolver(root, set);
  const resolve4 = (from, imp) => files[from]?.lang === "py" ? pyR(from, imp) : tsR(from, imp);
  const seen = /* @__PURE__ */ new Set();
  const edges = [];
  for (const p of paths) {
    for (const imp of files[p].imports) {
      for (const r2 of resolve4(p, imp)) {
        if (r2.path === p || !set.has(r2.path)) continue;
        const key = `${p}\0${r2.path}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push({ from: p, to: r2.path, kind: "import", exact: true });
      }
    }
  }
  for (const e of matchCalls(Object.values(files), resolve4)) {
    if (e.from !== e.to) edges.push(e);
  }
  return edges.sort((a, b) => cmp(a.from, b.from) || cmp(a.to, b.to) || cmp(a.kind, b.kind) || cmp(a.detail, b.detail));
}
async function assemble(root, files) {
  const sorted = {};
  for (const k of Object.keys(files).sort()) sorted[k] = files[k];
  return { root, files: sorted, edges: await computeEdges(root, sorted) };
}
async function buildIndex(root) {
  const listed = await listSourceFiles(root);
  const parsed = await parseMany(root, listed);
  const files = {};
  listed.forEach((p, i2) => {
    const pf = parsed[i2];
    if (pf) files[p] = pf;
  });
  return assemble(root, files);
}

// ../core/src/map/store.ts
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join as join4 } from "node:path";
var ID_RE = /^[a-z0-9][a-z0-9-]*$/;
var boxesDir = (root) => join4(root, ".codemap", "boxes");
function assertId(id) {
  if (typeof id !== "string" || !ID_RE.test(id)) throw new Error(`Invalid box id: ${JSON.stringify(id)}`);
}
var isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
var isSetBy = (v) => v === "user" || v === "ai";
var isField = (v) => isObj(v) && typeof v.value === "string" && isSetBy(v.setBy);
function validateBox(v) {
  if (!isObj(v)) return "not a JSON object";
  if (typeof v.id !== "string") return 'missing or invalid "id"';
  if (v.parent !== null && typeof v.parent !== "string") return 'missing or invalid "parent"';
  if (v.kind !== "app" && v.kind !== "area" && v.kind !== "module") return 'missing or invalid "kind"';
  if (!isField(v.name)) return 'missing or invalid "name"';
  if (!isField(v.description)) return 'missing or invalid "description"';
  if (!Array.isArray(v.files) || !v.files.every((f) => isObj(f) && typeof f.pattern === "string" && isSetBy(f.setBy)))
    return 'missing or invalid "files"';
  if (!Array.isArray(v.inferredEdges) || !v.inferredEdges.every((e) => isObj(e) && typeof e.to === "string" && typeof e.label === "string" && isSetBy(e.setBy)))
    return 'missing or invalid "inferredEdges"';
  return null;
}
function parseBox(raw) {
  const bad = validateBox(raw);
  if (bad) return { error: bad };
  const box = normalise(raw);
  const isApp = box.id === "app";
  if (isApp !== (box.parent === null) || isApp !== (box.kind === "app"))
    return { error: 'Only the root box "app" may have id "app", parent null and kind "app", and it must have all three' };
  return { box };
}
function findTreeProblems(boxes) {
  const live = new Map(boxes);
  const out2 = [];
  const drop = (id, message) => {
    live.delete(id);
    out2.push({ id, message });
  };
  const inCycle = /* @__PURE__ */ new Set();
  for (const start2 of live.keys()) {
    const seen = /* @__PURE__ */ new Set();
    let cur = start2;
    while (cur !== null && live.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      cur = live.get(cur).parent;
    }
    if (cur === start2) for (const id of seen) inCycle.add(id);
  }
  for (const id of inCycle) drop(id, "Parent cycle");
  for (let changed = true; changed; ) {
    changed = false;
    for (const [id, b] of [...live]) {
      if (b.parent !== null && !live.has(b.parent)) {
        drop(id, `Unknown parent "${b.parent}"`);
        changed = true;
      }
    }
  }
  return out2;
}
function normalise(v) {
  return serializable(v);
}
function serializable(b) {
  return {
    id: b.id,
    parent: b.parent,
    kind: b.kind,
    name: { value: b.name.value, setBy: b.name.setBy },
    description: { value: b.description.value, setBy: b.description.setBy },
    files: b.files.map((f) => ({ pattern: f.pattern, setBy: f.setBy })),
    inferredEdges: b.inferredEdges.map((e) => ({ to: e.to, label: e.label, setBy: e.setBy }))
  };
}
async function loadMap(root) {
  const problems = [];
  const valid = /* @__PURE__ */ new Map();
  const dir = boxesDir(root);
  let names = [];
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    names = entries.filter((e) => e.isFile() && e.name.endsWith(".json")).map((e) => e.name).sort();
  } catch {
    problems.push({ file: "app.json", message: 'No .codemap/boxes directory: root box "app" is missing' });
    return { map: { boxes: {} }, problems };
  }
  for (const name2 of names) {
    let parsed;
    try {
      parsed = JSON.parse(await readFile(join4(dir, name2), "utf8"));
    } catch (err3) {
      problems.push({ file: name2, message: `Invalid JSON: ${err3.message}` });
      continue;
    }
    const res = parseBox(parsed);
    if ("error" in res) {
      problems.push({ file: name2, message: res.error });
      continue;
    }
    const box = res.box;
    if (`${box.id}.json` !== name2) {
      problems.push({ file: name2, message: `Box id "${box.id}" does not match file name` });
      continue;
    }
    valid.set(box.id, box);
  }
  for (const { id, message } of findTreeProblems(valid)) {
    valid.delete(id);
    problems.push({ file: `${id}.json`, message });
  }
  if (!valid.has("app")) {
    problems.push({ file: "app.json", message: 'Root box "app" is missing' });
    return { map: { boxes: {} }, problems };
  }
  const boxes = {};
  for (const id of [...valid.keys()].sort()) boxes[id] = valid.get(id);
  return { map: { boxes }, problems };
}
async function saveBox(root, box) {
  assertId(box?.id);
  const dir = boxesDir(root);
  await mkdir(dir, { recursive: true });
  await writeFile(join4(dir, `${box.id}.json`), JSON.stringify(serializable(box), null, 2) + "\n", "utf8");
}
async function deleteBox(root, id) {
  assertId(id);
  await rm(join4(boxesDir(root), `${id}.json`), { force: true });
}

// ../core/src/map/guard.ts
var isUserSet = (b) => b.name?.setBy === "user" || b.description?.setBy === "user" || (b.files ?? []).some((f) => f.setBy === "user") || (b.inferredEdges ?? []).some((e) => e.setBy === "user");
function chain(boxes, id, fallback) {
  const parts2 = [];
  const seen = /* @__PURE__ */ new Set();
  let cur = id;
  while (cur !== null && !seen.has(cur)) {
    seen.add(cur);
    parts2.unshift(cur);
    const b = boxes[cur] ?? fallback[cur];
    cur = b ? b.parent : null;
  }
  return parts2.join("/");
}
function guardUserFields(before, after, options = {}) {
  const byUser = options?.allowUserChanges === true;
  try {
    const out2 = structuredClone(after);
    const prev = before.boxes;
    const boxes = out2.boxes;
    const restored = [];
    const ids = Object.keys(prev);
    const removeBoxes = new Set(options?.remove?.boxes ?? []);
    const removeEdges = new Set((options?.remove?.edges ?? []).map(([from, to]) => `${from}->${to}`));
    const edgeRemoved = (from, to) => removeEdges.has(`${from}->${to}`);
    const keepsUserBox = (id) => isUserSet(prev[id]) && !removeBoxes.has(id);
    const restoredIds = [];
    const restoreBox = (id, seen, child) => {
      if (boxes[id] || !prev[id] || seen.has(id)) return;
      seen.add(id);
      const parent = prev[id].parent;
      if (parent !== null) restoreBox(parent, seen, id);
      boxes[id] = structuredClone(prev[id]);
      boxes[id].inferredEdges = boxes[id].inferredEdges.filter((e) => !edgeRemoved(id, e.to));
      restoredIds.push(id);
      if (!byUser) restored.push(`${chain(boxes, id, prev)}: box restored`);
      else if (child === void 0 || keepsUserBox(id)) restored.push(`box ${id} (it holds your edits; to delete it, pass --remove ${id})`);
      else restored.push(`box ${id} (it holds restored box ${child})`);
    };
    for (const id of ids) if (!boxes[id] && keepsUserBox(id)) restoreBox(id, /* @__PURE__ */ new Set());
    if (byUser) for (const id of restoredIds) boxes[id].inferredEdges = boxes[id].inferredEdges.filter((e) => boxes[e.to]);
    for (const id of ids) {
      const was = prev[id];
      const now = boxes[id];
      if (!now) continue;
      const label2 = chain(boxes, id, prev);
      const kept = (w, n) => n.setBy === "user" && (byUser || n.value === w.value);
      if (was.name.setBy === "user" && !kept(was.name, now.name)) {
        now.name = { ...was.name };
        restored.push(`${label2}: name restored`);
      }
      if (was.description.setBy === "user" && !kept(was.description, now.description)) {
        now.description = { ...was.description };
        restored.push(`${label2}: description restored`);
      }
      if (!byUser && isUserSet(was) && now.parent !== was.parent) {
        if (was.parent !== null) restoreBox(was.parent, /* @__PURE__ */ new Set());
        now.parent = was.parent;
        restored.push(`${chain(boxes, id, prev)}: parent restored`);
      }
      for (const e of was.inferredEdges) {
        if (e.setBy !== "user" || edgeRemoved(id, e.to)) continue;
        if (byUser && !boxes[e.to]) continue;
        if (!now.inferredEdges.some((x) => x.to === e.to && x.setBy === "user" && (byUser || x.label === e.label))) {
          now.inferredEdges = now.inferredEdges.filter((x) => x.to !== e.to);
          now.inferredEdges.push({ ...e });
          restored.push(`${label2}: edge to ${e.to} restored`);
        }
      }
      for (const f of was.files) {
        if (f.setBy !== "user") continue;
        if (byUser && Object.values(boxes).some((b) => b.files.some((x) => x.pattern === f.pattern && x.setBy === "user"))) continue;
        let changed = false;
        if (!now.files.some((x) => x.pattern === f.pattern && x.setBy === "user")) {
          now.files = now.files.filter((x) => x.pattern !== f.pattern);
          now.files.push({ ...f });
          changed = true;
        }
        for (const other of Object.values(boxes)) {
          if (other.id !== id && other.files.some((x) => x.pattern === f.pattern)) {
            other.files = other.files.filter((x) => x.pattern !== f.pattern);
            changed = true;
          }
        }
        if (changed) restored.push(`${label2}: file ${f.pattern} restored`);
      }
    }
    for (let guardN = 0; guardN <= Object.keys(boxes).length + 1; guardN++) {
      const cyc = findCycle(boxes);
      if (!cyc) break;
      const id = cyc.find((c) => prev[c] && prev[c].parent !== boxes[c].parent && prev[c].parent !== null && boxes[prev[c].parent]) ?? cyc[0];
      const target = prev[id] && prev[id].parent !== boxes[id].parent && prev[id].parent !== null && boxes[prev[id].parent] ? prev[id].parent : "app";
      boxes[id].parent = target === id ? "app" : target;
      restored.push(`${chain(boxes, id, prev)}: parent restored`);
    }
    return { map: out2, restored };
  } catch {
    let map = before;
    try {
      map = structuredClone(before);
    } catch {
    }
    return { map, restored: ["guard failed: user edits restored from previous map"] };
  }
}
function findCycle(boxes) {
  for (const start2 of Object.keys(boxes)) {
    const seen = [];
    let cur = start2;
    while (cur !== null && boxes[cur] && !seen.includes(cur)) {
      seen.push(cur);
      cur = boxes[cur].parent;
    }
    if (cur !== null && boxes[cur]) return seen.slice(seen.indexOf(cur));
  }
  return null;
}

// ../core/src/map/assign.ts
var import_picomatch = __toESM(require_picomatch2(), 1);
function depthOf(map, id) {
  let d = 0;
  const seen = /* @__PURE__ */ new Set();
  let cur = map.boxes[id];
  while (cur && cur.parent !== null && !seen.has(cur.id)) {
    seen.add(cur.id);
    d++;
    cur = map.boxes[cur.parent];
  }
  return d;
}
function ancestorsOf(map, id) {
  const out2 = [];
  const seen = /* @__PURE__ */ new Set();
  let cur = map.boxes[id];
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    out2.push(cur.id);
    cur = cur.parent === null ? void 0 : map.boxes[cur.parent];
  }
  return out2;
}
function patternMatcher(pattern) {
  try {
    return (0, import_picomatch.default)(pattern, { dot: true, posixSlashes: true });
  } catch {
    return () => false;
  }
}
function dirSegments(p) {
  const parts2 = p.split("/");
  parts2.pop();
  return parts2;
}
function sharedPrefix(a, b) {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}
function better(a, b) {
  if (a.exact !== b.exact) return a.exact;
  if (a.depth !== b.depth) return a.depth > b.depth;
  if (a.user !== b.user) return a.user;
  return a.boxId < b.boxId;
}
function boxPicker(map) {
  const boxIds = Object.keys(map.boxes).sort();
  const matchers = /* @__PURE__ */ new Map();
  const matcherFor = (pattern) => {
    let m = matchers.get(pattern);
    if (!m) {
      m = patternMatcher(pattern);
      matchers.set(pattern, m);
    }
    return m;
  };
  const depths = new Map(boxIds.map((id) => [id, depthOf(map, id)]));
  return (p) => {
    const userCands = [];
    const aiCands = [];
    for (const id of boxIds) {
      const mine = { exact: false, matched: false };
      const theirs = { exact: false, matched: false };
      for (const a of map.boxes[id].files) {
        const isExact = a.pattern === p;
        if (!isExact && !matcherFor(a.pattern)(p)) continue;
        const t = a.setBy === "user" ? mine : theirs;
        t.matched = true;
        if (isExact) t.exact = true;
      }
      const depth = depths.get(id);
      if (mine.matched) userCands.push({ boxId: id, exact: mine.exact, depth, user: true });
      if (theirs.matched) aiCands.push({ boxId: id, exact: theirs.exact, depth, user: false });
    }
    const pickBest = (list) => {
      let b = null;
      for (const c of list) if (!b || better(c, b)) b = c;
      return b;
    };
    let best;
    const userBest = pickBest(userCands);
    if (userBest) {
      const within = (c) => c.boxId !== userBest.boxId && ancestorsOf(map, c.boxId).includes(userBest.boxId);
      best = pickBest([userBest, ...userCands.filter(within), ...aiCands.filter(within)]);
    } else best = pickBest(aiCands);
    return best?.boxId ?? null;
  };
}
function areaFinder(map, byFile) {
  const areas = Object.keys(map.boxes).sort().filter((id) => map.boxes[id].kind === "area");
  const folders = new Map(areas.map((a) => [a, /* @__PURE__ */ new Set()]));
  for (const [file, winner] of Object.entries(byFile)) {
    for (const anc of ancestorsOf(map, winner)) folders.get(anc)?.add(dirSegments(file).join("/"));
  }
  const areaDirs = new Map([...folders].map(([a, dirs]) => [a, [...dirs].map((d) => d === "" ? [] : d.split("/"))]));
  return (p) => {
    let area = "app";
    let tied = false;
    const dir = dirSegments(p);
    let bestScore = 0;
    for (const a of areas) {
      let score = 0;
      for (const d of areaDirs.get(a)) score = Math.max(score, sharedPrefix(dir, d));
      if (score > bestScore) {
        bestScore = score;
        area = a;
        tied = false;
      } else if (score > 0 && score === bestScore) tied = true;
    }
    return { area, tied };
  };
}
function assignFiles(map, index) {
  const pick = boxPicker(map);
  const paths = Object.keys(index.files).filter((p) => !index.files[p].isTest).sort();
  const byFile = {};
  const loose = [];
  for (const p of paths) {
    const box = pick(p);
    if (box !== null) byFile[p] = box;
    else loose.push(p);
  }
  const unsorted = {};
  if (loose.length) {
    const areaOf = areaFinder(map, byFile);
    for (const p of loose) (unsorted[areaOf(p).area] ??= []).push(p);
  }
  return { byFile, unsorted };
}

// ../core/src/map/view.ts
function basename(p) {
  return p.slice(p.lastIndexOf("/") + 1);
}
var cmp2 = (a, b) => a < b ? -1 : a > b ? 1 : 0;
function buildView(map, index, assignment, boxId) {
  const self2 = map.boxes[boxId];
  if (!self2) return { boxId, title: "", nodes: [], edges: [] };
  const owner = /* @__PURE__ */ new Map();
  for (const [f, b] of Object.entries(assignment.byFile)) {
    if (index.files[f] && !index.files[f].isTest && map.boxes[b]) owner.set(f, { box: b, loose: false });
  }
  for (const [a, files] of Object.entries(assignment.unsorted)) {
    if (!map.boxes[a]) continue;
    for (const f of files) if (index.files[f] && !index.files[f].isTest) owner.set(f, { box: a, loose: true });
  }
  const childIds = Object.keys(map.boxes).filter((id) => map.boxes[id].parent === boxId);
  const chain2 = /* @__PURE__ */ new Map();
  const chainOf = (id) => {
    let c = chain2.get(id);
    if (!c) {
      c = ancestorsOf(map, id);
      chain2.set(id, c);
    }
    return c;
  };
  const inSubtree = (id) => chainOf(id).includes(boxId);
  const nodeOfBox = (id) => {
    const c = chainOf(id);
    const i2 = c.indexOf(boxId);
    return i2 > 0 ? c[i2 - 1] : null;
  };
  const nodeOfFile = (f) => {
    const o = owner.get(f);
    if (!o || !inSubtree(o.box)) return null;
    if (o.box === boxId) return o.loose ? `unsorted:${boxId}` : f;
    return nodeOfBox(o.box);
  };
  const testsInto = /* @__PURE__ */ new Map();
  for (const e of index.edges) {
    const from = index.files[e.from], to = index.files[e.to];
    if (e.kind !== "import" || !from || !to || !from.isTest || to.isTest) continue;
    let s = testsInto.get(e.to);
    if (!s) {
      s = /* @__PURE__ */ new Set();
      testsInto.set(e.to, s);
    }
    s.add(e.from);
  }
  const filesOfNode = /* @__PURE__ */ new Map();
  for (const f of owner.keys()) {
    const n = nodeOfFile(f);
    if (n === null) continue;
    let l = filesOfNode.get(n);
    if (!l) {
      l = [];
      filesOfNode.set(n, l);
    }
    l.push(f);
  }
  const countsFor = (files) => {
    const tests = /* @__PURE__ */ new Set();
    for (const f of files) for (const t of testsInto.get(f) ?? []) tests.add(t);
    return { fileCount: files.length, testCount: tests.size };
  };
  const boxNodes = childIds.map((id) => {
    const b = map.boxes[id];
    const { fileCount, testCount } = countsFor(filesOfNode.get(id) ?? []);
    const grandKids = Object.keys(map.boxes).filter((k) => map.boxes[k].parent === id).length;
    const flags2 = [];
    if (grandKids > MAX_CHILD_BOXES || grandKids === 0 && fileCount > MAX_LEAF_FILES) flags2.push("needs-regrouping");
    if (isUserSet(b) && fileCount === 0) flags2.push("empty-user-box");
    return { id, kind: "box", label: b.name.value, description: b.description.value, fileCount, testCount, flags: flags2 };
  }).sort((a, b) => cmp2(a.label, b.label) || cmp2(a.id, b.id));
  const nodes = [...boxNodes];
  const unsortedId = `unsorted:${boxId}`;
  const unsortedFiles = filesOfNode.get(unsortedId);
  if (unsortedFiles && unsortedFiles.length) {
    nodes.push({
      id: unsortedId,
      kind: "unsorted",
      label: "Unsorted",
      description: "Files not yet assigned to a module",
      ...countsFor(unsortedFiles),
      flags: []
    });
  }
  const direct = Object.entries(assignment.byFile).filter(([f, b]) => b === boxId && owner.has(f)).map(([f]) => f).sort(cmp2);
  for (const f of direct) {
    nodes.push({ id: f, kind: "file", label: basename(f), description: "", ...countsFor([f]), flags: [] });
  }
  const agg = /* @__PURE__ */ new Map();
  for (const e of index.edges) {
    const a = nodeOfFile(e.from), b = nodeOfFile(e.to);
    if (a === null || b === null || a === b) continue;
    const key = `${a}\0${b}\0${e.kind}`;
    const cur = agg.get(key);
    if (cur) cur.weight++;
    else agg.set(key, { from: a, to: b, kind: e.kind, exact: true, weight: 1 });
  }
  for (const id of Object.keys(map.boxes)) {
    if (!inSubtree(id)) continue;
    for (const ie of map.boxes[id].inferredEdges) {
      if (!map.boxes[ie.to]) continue;
      const a = nodeOfBox(id), b = nodeOfBox(ie.to);
      if (a === null || b === null || a === b) continue;
      const key = `${a}\0${b}\0inferred`;
      if (!agg.has(key)) agg.set(key, { from: a, to: b, kind: "inferred", exact: false, weight: 1 });
    }
  }
  const edges = [...agg.values()].sort((x, y) => cmp2(x.from, y.from) || cmp2(x.to, y.to) || cmp2(x.kind, y.kind));
  return { boxId, title: self2.name.value, nodes, edges };
}

// ../core/src/summary.ts
var MAX_DIR_DEPTH = 4;
var MAX_IMPORT_DEPTH = 3;
var MAX_IMPORT_PAIRS = 40;
var MAX_SYMBOLS_PER_DIR = 8;
var MAX_DIR_LINES = 150;
var MIN_DIR_FILES = 3;
var ROUTES_BUDGET = 6e3;
var CALLS_BUDGET = 5e3;
var MAX_ROUTES_PER_FILE = 3;
var size = (lines) => lines.reduce((n, l) => n + l.length + 1, 0);
function truncate(lines, budget) {
  if (size(lines) <= budget) return lines;
  const out2 = [];
  let used = 0;
  const reserve = 30;
  for (const l of lines) {
    if (used + l.length + 1 + reserve > budget) break;
    out2.push(l);
    used += l.length + 1;
  }
  out2.push(`+${lines.length - out2.length} more files`);
  return out2;
}
var byCountThenName = (a, b) => {
  const x = typeof a[1] === "number" ? a[1] : a[1].length, y = typeof b[1] === "number" ? b[1] : b[1].length;
  return y - x || cmp3(a[0], b[0]);
};
function routesSection(routes) {
  const full = [...new Set(routes.map((r2) => `${r2.method} ${r2.path} -> ${r2.file}`))].sort(cmp3);
  if (size(full) <= ROUTES_BUDGET) return full;
  const byFile = /* @__PURE__ */ new Map();
  for (const r2 of routes) (byFile.get(r2.file) ?? byFile.set(r2.file, []).get(r2.file)).push(`${r2.method} ${r2.path}`);
  const lines = [...byFile.entries()].map(([f, l]) => [f, [...new Set(l)].sort(cmp3)]).sort(byCountThenName).map(([f, l]) => {
    const shown = l.slice(0, MAX_ROUTES_PER_FILE).join(", ");
    const more = l.length > MAX_ROUTES_PER_FILE ? `, +${l.length - MAX_ROUTES_PER_FILE} more` : "";
    return `${f} \u2014 ${l.length} routes: ${shown}${more}`;
  });
  return [`(grouped: ${full.length} routes total)`, ...truncate(lines, ROUTES_BUDGET - 40)];
}
function callsSection(edges) {
  const full = [...new Set(edges.map((e) => `${e.from} -> ${e.detail}`))].sort(cmp3);
  if (size(full) <= CALLS_BUDGET) return full;
  const pairs = /* @__PURE__ */ new Map();
  for (const e of edges) {
    const k = `${e.from} -> ${e.to}`;
    pairs.set(k, (pairs.get(k) ?? 0) + 1);
  }
  const lines = [...pairs.entries()].sort(byCountThenName).map(([k, n]) => `${k} (${n} calls)`);
  return [`(grouped: ${edges.length} calls total)`, ...truncate(lines, CALLS_BUDGET - 40)];
}
var cmp3 = (a, b) => a < b ? -1 : a > b ? 1 : 0;
function dirOf(path3, depth) {
  const parts2 = path3.split("/").slice(0, -1).slice(0, depth);
  return parts2.join("/");
}
var parentDir = (d) => d.split("/").slice(0, -1).join("/");
var label = (d) => d ? `${d}/` : "./";
function directories(files) {
  const buckets = /* @__PURE__ */ new Map();
  for (const f of files) {
    const d = dirOf(f.path, MAX_DIR_DEPTH);
    (buckets.get(d) ?? buckets.set(d, []).get(d)).push(f);
  }
  const order = [...buckets.keys()].sort((a, b) => b.split("/").length - a.split("/").length || cmp3(a, b));
  for (const d of order) {
    if (d === "") continue;
    const list = buckets.get(d);
    if (list.length >= MIN_DIR_FILES) continue;
    const p = parentDir(d);
    (buckets.get(p) ?? buckets.set(p, []).get(p)).push(...list);
    buckets.delete(d);
  }
  const lines = [];
  for (const d of [...buckets.keys()].sort(cmp3)) {
    const list = buckets.get(d).sort((a, b) => cmp3(a.path, b.path));
    const names = [];
    const seen = /* @__PURE__ */ new Set();
    for (const f of list) {
      for (const s of f.symbols) {
        if (s.kind === "method" || seen.has(s.name)) continue;
        seen.add(s.name);
        names.push(s.name);
      }
    }
    const syms = names.slice(0, MAX_SYMBOLS_PER_DIR).join(", ");
    lines.push(`${label(d)} \u2014 ${list.length} files \u2014 ${syms}`);
  }
  if (lines.length > MAX_DIR_LINES) {
    const extra = lines.length - MAX_DIR_LINES;
    return [...lines.slice(0, MAX_DIR_LINES), `\u2026 ${extra} more directories`];
  }
  return lines;
}
function pyOnlyResolver(index) {
  const pyR = createPyResolver(index.root, new Set(Object.keys(index.files)));
  return (from, imp) => index.files[from]?.lang === "py" ? pyR(from, imp) : [];
}
var ENTRY_NAMES = /* @__PURE__ */ new Set(["main.py", "app.py"]);
function isEntry(path3) {
  const parts2 = path3.split("/");
  const base = parts2[parts2.length - 1];
  if (ENTRY_NAMES.has(base)) return true;
  if ((base === "page.tsx" || base === "layout.tsx") && parts2.slice(0, -1).includes("app")) return true;
  if (/^index\.tsx?$/.test(base) && (parts2.length <= 2 || parts2.length === 3 && parts2[1] === "src")) return true;
  return false;
}
function summarize(index) {
  const all = Object.values(index.files);
  const src = all.filter((f) => !f.isTest);
  const tests = all.length - src.length;
  const out2 = [];
  out2.push("# Repo summary", "", `Source files: ${src.length} (+${tests} test files)`, "");
  out2.push("## Directories", "", ...directories(src), "");
  const srcPaths = new Set(src.map((f) => f.path));
  const pairs = /* @__PURE__ */ new Map();
  for (const e of index.edges) {
    if (e.kind !== "import" || !srcPaths.has(e.from) || !srcPaths.has(e.to)) continue;
    const a = label(dirOf(e.from, MAX_IMPORT_DEPTH)), b = label(dirOf(e.to, MAX_IMPORT_DEPTH));
    if (a === b) continue;
    const k = `${a} -> ${b}`;
    pairs.set(k, (pairs.get(k) ?? 0) + 1);
  }
  const top = [...pairs.entries()].sort((x, y) => y[1] - x[1] || cmp3(x[0], y[0])).slice(0, MAX_IMPORT_PAIRS);
  out2.push("## Cross-directory imports", "", ...top.map(([k, n]) => `${k}, ${n}`), "");
  let routes = [];
  try {
    routes = routeTable(src, pyOnlyResolver(index));
  } catch {
    routes = [];
  }
  out2.push("## HTTP routes", "", ...routesSection(routes), "");
  const calls = index.edges.filter((e) => e.kind === "call" && e.detail);
  out2.push("## Frontend\u2192backend calls", "", ...callsSection(calls), "");
  out2.push("## Entry points", "", ...src.map((f) => f.path).filter(isEntry).sort(cmp3), "");
  return out2.join("\n");
}

// ../core/src/proposal.ts
var ID_RE2 = /^[a-z0-9][a-z0-9-]*$/;
var MAX_LISTED_DIRS = 10;
var err2 = (message, boxId) => ({ level: "error", ...boxId !== void 0 ? { boxId } : {}, message });
var warn = (message, boxId) => ({ level: "warning", ...boxId !== void 0 ? { boxId } : {}, message });
function sortIssues(issues) {
  const rank = (i2) => i2.level === "error" ? 0 : 1;
  return issues.sort((a, b) => rank(a) - rank(b) || (a.boxId ?? "").localeCompare(b.boxId ?? "") || a.message.localeCompare(b.message));
}
function parseProposal(raw) {
  const issues = [];
  const boxes = {};
  const list = typeof raw === "object" && raw !== null ? raw.boxes : void 0;
  if (!Array.isArray(list)) {
    issues.push(err2('proposal must be a JSON object of the form { "boxes": [ ... ] }'));
    return { map: { boxes }, issues };
  }
  list.forEach((entry, i2) => {
    const res = parseBox(entry);
    if ("error" in res) {
      const id = typeof entry === "object" && entry !== null ? entry.id : void 0;
      const where = typeof id === "string" ? `box "${id}"` : `boxes[${i2}]`;
      issues.push(err2(`${where} is invalid: ${res.error}`, typeof id === "string" ? id : void 0));
      return;
    }
    const box = res.box;
    if (!ID_RE2.test(box.id)) {
      issues.push(err2(`box id "${box.id}" is invalid: use lowercase letters, digits and "-", starting with a letter or digit`, box.id));
      return;
    }
    if (boxes[box.id]) {
      issues.push(err2(`duplicate box id "${box.id}": every box needs a unique id`, box.id));
      return;
    }
    boxes[box.id] = box;
  });
  return { map: { boxes }, issues: sortIssues(issues) };
}
function validateProposal(map, index) {
  const issues = [];
  const boxes = Object.values(map.boxes);
  if (!map.boxes.app) issues.push(err2('the root box "app" is missing: a proposal needs exactly one box with id "app"', "app"));
  for (const { id, message } of findTreeProblems(new Map(Object.entries(map.boxes)))) {
    issues.push(err2(message === "Parent cycle" ? `box "${id}" is part of a parent cycle: follow its "parent" links and break the loop` : `box "${id}" has ${message.charAt(0).toLowerCase()}${message.slice(1)}: it must be the id of a box in the proposal`, id));
  }
  for (const b of boxes) {
    const parent = b.parent === null ? void 0 : map.boxes[b.parent];
    if (!parent) continue;
    if (b.kind === "area" && parent.id !== "app")
      issues.push(err2(`area "${b.id}" has parent "${parent.id}": an area's parent must be "app"`, b.id));
    if (b.kind === "module" && parent.kind !== "area" && parent.kind !== "module")
      issues.push(err2(`module "${b.id}" has parent "${parent.id}" (kind ${parent.kind}): a module's parent must be an area or a module`, b.id));
  }
  const children = /* @__PURE__ */ new Map();
  for (const b of boxes) if (b.parent !== null) (children.get(b.parent) ?? children.set(b.parent, []).get(b.parent)).push(b.id);
  for (const [id, kids] of children)
    if (map.boxes[id] && kids.length > MAX_CHILD_BOXES)
      issues.push(err2(`box "${id}" has ${kids.length} child boxes (max ${MAX_CHILD_BOXES}): group some of them under a new module`, id));
  const limit = (setBy, message, boxId) => setBy === "user" ? warn(message, boxId) : err2(message, boxId);
  for (const b of boxes) {
    const name2 = b.name.value;
    if (name2.trim().length === 0) issues.push(limit(b.name.setBy, `box "${b.id}" has an empty name`, b.id));
    else if (name2.length > MAX_NAME_CHARS) issues.push(limit(b.name.setBy, `box "${b.id}" has a name of ${name2.length} characters (max ${MAX_NAME_CHARS})`, b.id));
    const desc = b.description.value;
    if (desc.length > MAX_DESCRIPTION_CHARS) issues.push(limit(b.description.setBy, `box "${b.id}" has a description of ${desc.length} characters (max ${MAX_DESCRIPTION_CHARS})`, b.id));
    if (/[\r\n]/.test(desc)) issues.push(limit(b.description.setBy, `box "${b.id}" has a description with a line break: use a single line`, b.id));
    for (const e of b.inferredEdges) {
      if (e.to === b.id) issues.push(err2(`box "${b.id}" has an edge to itself: "to" must be a different box`, b.id));
      else if (!map.boxes[e.to]) issues.push(err2(`box "${b.id}" has an edge to unknown box "${e.to}": "to" must be a box id in the proposal`, b.id));
      if (e.label.length > MAX_LABEL_CHARS)
        issues.push(limit(e.setBy, `box "${b.id}" has an edge to "${e.to}" with a label of ${e.label.length} characters (max ${MAX_LABEL_CHARS})`, b.id));
    }
  }
  const sourcePaths = Object.keys(index.files).filter((p) => !index.files[p].isTest).sort();
  for (const b of boxes) {
    for (const f of b.files) {
      const m = patternMatcher(f.pattern);
      if (sourcePaths.some((p) => p === f.pattern || m(p))) continue;
      const text = `box "${b.id}" has the file pattern "${f.pattern}" that matches no source file`;
      issues.push(f.setBy === "user" ? warn(text, b.id) : err2(`${text}: fix or remove it`, b.id));
    }
  }
  const assignment = assignFiles(map, index);
  const perBox = /* @__PURE__ */ new Map();
  for (const id of Object.values(assignment.byFile)) perBox.set(id, (perBox.get(id) ?? 0) + 1);
  for (const b of boxes) {
    const n = perBox.get(b.id) ?? 0;
    if (b.kind === "module" && !children.has(b.id) && n > MAX_LEAF_FILES)
      issues.push(warn(`module "${b.id}" has ${n} files (max ${MAX_LEAF_FILES} for a leaf): needs regrouping into sub-modules`, b.id));
  }
  const assigned = Object.keys(assignment.byFile).length;
  const unsortedFiles = Object.values(assignment.unsorted).flat();
  const coverage = { sourceFiles: sourcePaths.length, assigned, unsorted: sourcePaths.length - assigned };
  if (coverage.sourceFiles > 0 && assigned / coverage.sourceFiles < 0.9) {
    const dirs = /* @__PURE__ */ new Map();
    for (const p of unsortedFiles) {
      const i2 = p.lastIndexOf("/");
      const d = i2 < 0 ? "." : p.slice(0, i2);
      dirs.set(d, (dirs.get(d) ?? 0) + 1);
    }
    const top = [...dirs].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, MAX_LISTED_DIRS);
    const pct = Math.round(assigned / coverage.sourceFiles * 100);
    issues.push(warn(`only ${assigned} of ${coverage.sourceFiles} source files (${pct}%) are assigned to a box; unsorted directories: ${top.map(([d, n]) => `${d} (${n})`).join(", ")}`));
  }
  return { issues: sortIssues(issues), coverage };
}

// ../core/src/fingerprint.ts
var OUTDATED_RATIO = 0.3;
function boxFingerprints(map, index, assignment) {
  const out2 = {};
  for (const id of Object.keys(map.boxes).sort()) out2[id] = {};
  const add = (path3, owner) => {
    const hash = index.files[path3]?.contentHash;
    if (hash === void 0) return;
    for (const id of ancestorsOf(map, owner)) if (out2[id]) out2[id][path3] = hash;
  };
  for (const [path3, owner] of Object.entries(assignment.byFile)) add(path3, owner);
  for (const [owner, paths] of Object.entries(assignment.unsorted)) for (const p of paths) add(p, owner);
  for (const id of Object.keys(out2)) {
    out2[id] = Object.fromEntries(Object.entries(out2[id]).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  }
  return out2;
}
function outdatedBoxes(before, now) {
  const ids = [];
  for (const id of Object.keys(before)) {
    const was = before[id];
    const is = now[id];
    if (!is) continue;
    const wasPaths = Object.keys(was);
    const nowPaths = Object.keys(is);
    if (wasPaths.length === 0) {
      if (nowPaths.length >= 1) ids.push(id);
      continue;
    }
    let delta = 0;
    for (const p of wasPaths) if (!(p in is) || is[p] !== was[p]) delta++;
    for (const p of nowPaths) if (!(p in was)) delta++;
    if (delta / Math.max(1, wasPaths.length) >= OUTDATED_RATIO) ids.push(id);
  }
  return ids.sort();
}
function mergeFingerprints(previous, fresh, before, after) {
  const out2 = {};
  for (const id of Object.keys(after.boxes).sort()) {
    const was = before.boxes[id];
    const kept = Object.prototype.hasOwnProperty.call(previous, id) ? previous[id] : void 0;
    const recompute = !was || !kept || was.description.value !== after.boxes[id].description.value;
    out2[id] = recompute ? fresh[id] ?? {} : kept;
  }
  return out2;
}

// src/cli.ts
import { existsSync as existsSync4, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, join as join6, relative, resolve as resolve3 } from "node:path";

// src/root.ts
import { execFileSync } from "node:child_process";
import { existsSync as existsSync3, statSync } from "node:fs";
import { dirname, join as join5, resolve as resolve2 } from "node:path";
var hasMap = (dir) => {
  try {
    return statSync(join5(dir, ".codemap")).isDirectory();
  } catch {
    return false;
  }
};
function findRoot(start2) {
  const from = resolve2(start2);
  for (let dir = from; ; dir = dirname(dir)) {
    if (hasMap(dir)) return dir;
    if (dirname(dir) === dir) break;
  }
  return gitTopLevel(from);
}
function gitTopLevel(start2) {
  const from = resolve2(start2);
  try {
    const top = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: from, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    if (top && existsSync3(top)) return resolve2(top);
  } catch {
  }
  return from;
}

// src/cli.ts
var USAGE = [
  "usage: zoomout <command> [args]",
  "  init                      create the .codemap layout",
  "  summary                   print the code structure and the current map",
  "  export                    write .codemap/.local/proposal.json from the current map",
  "  apply [--by-user]         validate and save .codemap/.local/proposal.json",
  "        [--remove <id>|<from>:<to>[,...]]  with --by-user: let a box or edge the person removed stay removed",
  "  status [--json]           map problems, regrouping needs, unsorted files, outdated boxes",
  "  owners [--json] <path>... print the box that owns each path"
].join("\n");
var Fail = class extends Error {
};
var FLAGS = {
  init: [],
  summary: [],
  export: [],
  apply: ["--by-user", "--remove"],
  status: ["--json"],
  owners: ["--json"]
};
var VALUE_FLAGS = /* @__PURE__ */ new Set(["--remove"]);
var usage = (message) => new Fail(`error: ${message}
${USAGE}`);
function parseArgs(cmd, rest) {
  const flags2 = /* @__PURE__ */ new Set();
  const values = {};
  const args2 = [];
  for (let i2 = 0; i2 < rest.length; i2++) {
    const a = rest[i2];
    if (!a.startsWith("--")) {
      if (cmd !== "owners") throw usage(`"${cmd}" takes no argument "${a}"`);
      args2.push(a);
      continue;
    }
    const eq = a.indexOf("=");
    const name2 = eq < 0 ? a : a.slice(0, eq);
    if (!FLAGS[cmd].includes(name2)) throw usage(`unknown flag "${a}" for "${cmd}"`);
    if (VALUE_FLAGS.has(name2)) {
      const v = eq < 0 ? rest[++i2] : a.slice(eq + 1);
      if (v === void 0 || v.startsWith("--")) throw usage(`${name2} needs a value`);
      (values[name2] ??= []).push(v);
    } else {
      if (eq >= 0) throw usage(`${name2} takes no value`);
      flags2.add(name2);
    }
  }
  return { flags: flags2, values, args: args2 };
}
function parseRemovals(raw) {
  const out2 = { boxes: [], edges: [] };
  for (const item of raw.flatMap((v) => v.split(",")).map((v) => v.trim())) {
    if (item === "") throw usage("--remove needs a box id or an edge <from>:<to>");
    const sep = item.includes("->") ? "->" : item.includes(":") ? ":" : null;
    if (sep === null) {
      if (!out2.boxes.includes(item)) out2.boxes.push(item);
      continue;
    }
    const at = item.indexOf(sep);
    const from = item.slice(0, at).trim();
    const to = item.slice(at + sep.length).trim();
    if (!from || !to || to.includes("->") || to.includes(":")) throw usage(`--remove "${item}" is not an edge of the form <from>:<to>`);
    if (!out2.edges.some(([f, t]) => f === from && t === to)) out2.edges.push([from, to]);
  }
  return out2;
}
var hasEdge = (map, from, to) => (map.boxes[from]?.inferredEdges ?? []).some((e) => e.to === to);
var cmp4 = (a, b) => a < b ? -1 : a > b ? 1 : 0;
var json = (v) => JSON.stringify(v, null, 2) + "\n";
var PROPOSAL_REL = ".codemap/.local/proposal.json";
var local = (root, name2) => join6(root, ".codemap", ".local", name2);
function ensureGitignore(root) {
  const dir = join6(root, ".codemap");
  mkdirSync(dir, { recursive: true });
  if (!existsSync4(join6(dir, ".gitignore"))) writeFileSync(join6(dir, ".gitignore"), ".local/\n", "utf8");
}
var writeLocal = (root, name2, text) => {
  ensureGitignore(root);
  mkdirSync(join6(root, ".codemap", ".local"), { recursive: true });
  writeFileSync(local(root, name2), text, "utf8");
};
var readJsonFile = (path3) => JSON.parse(readFileSync(path3, "utf8"));
var sortedBoxes = (map) => Object.values(map.boxes).sort((a, b) => cmp4(a.id, b.id));
function init2(root) {
  const dir = join6(root, ".codemap");
  ensureGitignore(root);
  mkdirSync(join6(dir, "boxes"), { recursive: true });
  if (!existsSync4(join6(dir, "settings.json"))) writeFileSync(join6(dir, "settings.json"), json({ refreshDescriptionsAfterTurn: false }), "utf8");
  return `${root}
`;
}
async function summary(root) {
  const index = await buildIndex(root);
  let out2 = summarize(index).replace(/\n+$/, "") + "\n";
  const { map } = await loadMap(root);
  const boxes = sortedBoxes(map);
  if (boxes.length > 0) {
    const assignment = assignFiles(map, index);
    const counts = boxFingerprints(map, index, assignment);
    out2 += "\n## Current map\n";
    for (const b of boxes) {
      const n = Object.keys(counts[b.id] ?? {}).length;
      out2 += `${b.id} (${b.kind}, parent ${b.parent ?? "none"}) "${b.name.value}" [name:${b.name.setBy}] \u2014 ${n} files
`;
    }
  }
  return out2;
}
async function exportMap(root) {
  const { map } = await loadMap(root);
  const boxes = sortedBoxes(map);
  writeLocal(root, "proposal.json", json({ boxes }));
  return `${PROPOSAL_REL}
`;
}
var fmtIssue = (i2) => `${i2.level}${i2.boxId ? ` [${i2.boxId}]` : ""}: ${i2.message}`;
async function apply(root, byUser, remove) {
  const proposalPath = local(root, "proposal.json");
  if (!existsSync4(proposalPath)) throw new Fail(`error: no proposal at ${PROPOSAL_REL}; run "zoomout export" first`);
  ensureGitignore(root);
  const boxesDir2 = join6(root, ".codemap", "boxes");
  const hasBoxFiles = existsSync4(boxesDir2) && readdirSync(boxesDir2).some((n) => n.endsWith(".json"));
  const current = await loadMap(root);
  if (hasBoxFiles && current.problems.length > 0) {
    throw new Fail(`error: the current map has problems, nothing was saved
${current.problems.map((p) => `  ${p.file}: ${p.message}`).join("\n")}
Fix or delete the affected box file(s) in .codemap/boxes/, then run apply again.`);
  }
  for (const id of remove.boxes) {
    if (!current.map.boxes[id]) throw new Fail(`error: --remove ${id}: there is no box "${id}" in the current map, nothing was saved`);
  }
  for (const [from, to] of remove.edges) {
    if (!hasEdge(current.map, from, to)) throw new Fail(`error: --remove ${from}:${to}: there is no edge ${from} -> ${to} in the current map, nothing was saved`);
  }
  let raw;
  try {
    raw = readJsonFile(proposalPath);
  } catch (e) {
    throw new Fail(`error: proposal.json is not valid JSON: ${e.message}`);
  }
  const index = await buildIndex(root);
  const parsed = parseProposal(raw);
  const first = validateProposal(parsed.map, index);
  const errors = [...parsed.issues, ...first.issues].filter((i2) => i2.level === "error");
  if (errors.length > 0) {
    throw new Fail(`error: proposal rejected, nothing was saved
${[...parsed.issues, ...first.issues].map(fmtIssue).join("\n")}`);
  }
  for (const id of remove.boxes) {
    if (parsed.map.boxes[id]) throw new Fail(`error: --remove ${id}: the proposal still has box "${id}"; delete it from ${PROPOSAL_REL} too, nothing was saved`);
  }
  for (const [from, to] of remove.edges) {
    if (hasEdge(parsed.map, from, to)) throw new Fail(`error: --remove ${from}:${to}: the proposal still has that edge; delete it from ${PROPOSAL_REL} too, nothing was saved`);
  }
  const guarded = guardUserFields(current.map, parsed.map, { allowUserChanges: byUser, remove });
  const result = guarded.map;
  const restored = guarded.restored;
  const final = validateProposal(result, index);
  const warnings = [];
  for (const i2 of final.issues) if (i2.level === "error") warnings.push(`warning${i2.boxId ? ` [${i2.boxId}]` : ""}: ${i2.message}`);
  for (const i2 of final.issues) if (i2.level === "warning") warnings.push(fmtIssue(i2));
  const boxes = sortedBoxes(result);
  const keep = new Set(boxes.map((b) => b.id));
  for (const b of boxes) await saveBox(root, b);
  const dir = join6(root, ".codemap", "boxes");
  const removed = [];
  for (const name2 of existsSync4(dir) ? readdirSync(dir).sort() : []) {
    if (!name2.endsWith(".json")) continue;
    const id = name2.slice(0, -".json".length);
    if (keep.has(id)) continue;
    try {
      await deleteBox(root, id);
      removed.push(id);
    } catch {
    }
  }
  let previous = {};
  try {
    const raw2 = readJsonFile(local(root, "fingerprints.json"));
    if (raw2 && typeof raw2 === "object" && !Array.isArray(raw2)) previous = raw2;
  } catch {
  }
  const assignment = assignFiles(result, index);
  const fresh = boxFingerprints(result, index, assignment);
  writeLocal(root, "fingerprints.json", json(mergeFingerprints(previous, fresh, current.map, result)));
  rmSync(proposalPath, { force: true });
  rmSync(local(root, "snapshot.json"), { force: true });
  const areas = boxes.filter((b) => b.kind === "area").length;
  const modules = boxes.filter((b) => b.kind === "module").length;
  const c = final.coverage;
  let out2 = `Saved ${boxes.length} boxes (${areas} areas, ${modules} modules). Coverage: ${c.assigned} of ${c.sourceFiles} source files (${c.unsorted} unsorted).
`;
  for (const r2 of restored) out2 += `restored: ${r2}
`;
  const sourcePaths = Object.keys(index.files).filter((p) => !index.files[p].isTest).sort();
  for (const id of removed) {
    const userFiles = remove.boxes.includes(id) ? (current.map.boxes[id]?.files ?? []).filter((x) => x.setBy === "user") : [];
    if (userFiles.length === 0) {
      out2 += `removed: ${id}
`;
      continue;
    }
    const dest = /* @__PURE__ */ new Map();
    for (const x of userFiles) {
      const m = patternMatcher(x.pattern);
      const hits = sourcePaths.filter((p) => p === x.pattern || m(p));
      if (hits.length === 0) dest.set(x.pattern, "no matching files");
      for (const p of hits) dest.set(p, assignment.byFile[p] ?? "unsorted");
    }
    out2 += `removed: ${id} (its user-set files now go to: ${[...dest].map(([p, to]) => `${p} -> ${to}`).join(", ")})
`;
  }
  for (const [from, to] of remove.edges) out2 += `removed: edge ${from} -> ${to}
`;
  for (const w of warnings) out2 += `${w}
`;
  return out2;
}
async function status(root, asJson) {
  const index = await buildIndex(root);
  const { map, problems } = await loadMap(root);
  const assignment = assignFiles(map, index);
  const needsRegrouping = [];
  for (const id of Object.keys(map.boxes).sort()) {
    for (const n of buildView(map, index, assignment, id).nodes) {
      if (n.kind === "box" && n.flags.includes("needs-regrouping") && !needsRegrouping.includes(n.id)) needsRegrouping.push(n.id);
    }
  }
  needsRegrouping.sort();
  const unsorted = {};
  for (const area of Object.keys(assignment.unsorted).sort()) {
    const files = assignment.unsorted[area];
    if (files.length > 0) unsorted[area] = { count: files.length, first: [...files].sort().slice(0, 5) };
  }
  let outdated = [];
  const fpPath = local(root, "fingerprints.json");
  if (existsSync4(fpPath)) {
    try {
      outdated = outdatedBoxes(readJsonFile(fpPath), boxFingerprints(map, index, assignment));
    } catch {
      outdated = [];
    }
  }
  const coverage = validateProposal(map, index).coverage;
  const report = { problems, needsRegrouping, unsorted, outdated, coverage };
  if (asJson) return json(report);
  let out2 = "";
  out2 += problems.length ? `Map problems:
${problems.map((p) => `  ${p.file}: ${p.message}`).join("\n")}
` : "Map problems: none\n";
  out2 += needsRegrouping.length ? `Needs regrouping: ${needsRegrouping.join(", ")}
` : "Needs regrouping: none\n";
  const areas = Object.keys(unsorted);
  if (areas.length) {
    out2 += "Unsorted files:\n";
    for (const a of areas) out2 += `  ${a}: ${unsorted[a].count} (${unsorted[a].first.join(", ")}${unsorted[a].count > 5 ? ", ..." : ""})
`;
  } else out2 += "Unsorted files: none\n";
  out2 += outdated.length ? `Outdated boxes: ${outdated.join(", ")}
` : "Outdated boxes: none\n";
  out2 += `Coverage: ${coverage.assigned} of ${coverage.sourceFiles} source files (${coverage.unsorted} unsorted).
`;
  return out2;
}
async function owners(root, paths, asJson) {
  const norm = paths.map((p) => {
    const abs2 = isAbsolute(p) ? p : null;
    const rel = abs2 ? relative(root, abs2) : p;
    return toPosix(rel).replace(/^(\.\/)+/, "");
  });
  const files = {};
  for (const p of norm) {
    files[p] = {
      path: p,
      lang: detectLang(p) ?? "ts",
      isTest: isTestFile(p),
      parseError: false,
      symbols: [],
      imports: [],
      routes: [],
      routers: [],
      includes: [],
      httpCalls: [],
      contentHash: ""
    };
  }
  const { map } = await loadMap(root);
  const byFile = assignFiles(map, { root, files, edges: [] }).byFile;
  const result = {};
  for (const p of norm) result[p] = byFile[p] ?? null;
  if (asJson) return json(result);
  return Object.entries(result).map(([p, id]) => `${p}	${id ?? "-"}`).join("\n") + "\n";
}
async function run2(argv, cwd) {
  const [cmd, ...rest] = argv;
  try {
    if (!cmd || !Object.hasOwn(FLAGS, cmd)) return { code: 1, out: "", err: USAGE + "\n" };
    const { flags: flags2, values, args: args2 } = parseArgs(cmd, rest);
    const byUser = flags2.has("--by-user");
    const remove = parseRemovals(values["--remove"] ?? []);
    if (!byUser && (remove.boxes.length > 0 || remove.edges.length > 0)) throw usage("--remove needs --by-user");
    const root = cmd === "init" ? gitTopLevel(resolve3(cwd)) : findRoot(resolve3(cwd));
    const asJson = flags2.has("--json");
    let out2;
    switch (cmd) {
      case "init":
        out2 = init2(root);
        break;
      case "summary":
        out2 = await summary(root);
        break;
      case "export":
        out2 = await exportMap(root);
        break;
      case "apply":
        out2 = await apply(root, byUser, remove);
        break;
      case "status":
        out2 = await status(root, asJson);
        break;
      default:
        out2 = await owners(root, args2, asJson);
    }
    return { code: 0, out: out2, err: "" };
  } catch (e) {
    const msg = e instanceof Fail ? e.message : `error: ${e instanceof Error ? e.message : String(e)}`;
    return { code: 1, out: "", err: msg + "\n" };
  }
}

// src/main.ts
setWasmDir(join7(dirname2(fileURLToPath(import.meta.url)), "wasm"));
var r = await run2(process.argv.slice(2), process.cwd());
if (r.out) process.stdout.write(r.out);
if (r.err) process.stderr.write(r.err);
process.exitCode = r.code;
