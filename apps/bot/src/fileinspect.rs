//! Pure file-inspection helpers ported from `plugins/owner/owner-file.ts`.
//! Everything here is offline-testable: no fs, no network, no WhatsApp.

use regex::Regex;
use serde_json::Value;
use std::sync::LazyLock;

pub const BLOCK_LINES: usize = 500;
pub const MAX_PARTS: usize = 5;

#[derive(Debug, Clone, PartialEq)]
pub struct Target {
    pub segs: Vec<String>,
    pub range: Option<(u32, u32)>,
}

/// Port of `parseTarget`: splits an optional `:from-to` (or `:n`) suffix off
/// the last path segment.
pub fn parse_target(segs: &[String]) -> Target {
    static RE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^(.+?):(\d+)(?:-(\d+))?$").unwrap());
    let Some(last) = segs.last() else {
        return Target {
            segs: vec![],
            range: None,
        };
    };
    if let Some(c) = RE.captures(last) {
        let mut out = segs[..segs.len() - 1].to_vec();
        out.push(c[1].to_string());
        let from: u32 = c[2].parse().unwrap_or(1);
        let to: u32 = c
            .get(3)
            .and_then(|m| m.as_str().parse().ok())
            .unwrap_or(from);
        Target {
            segs: out,
            range: Some((from, to)),
        }
    } else {
        Target {
            segs: segs.to_vec(),
            range: None,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct CodePart {
    pub from: usize,
    pub to: usize,
    pub code: String,
}

/// Port of `splitParts`: chunks lines into blocks of at most `BLOCK_LINES`,
/// tracking 1-based line numbers relative to the file.
pub fn split_parts(lines: &[String], start_line: usize) -> Vec<CodePart> {
    let mut parts = Vec::new();
    let mut buf: Vec<&str> = Vec::new();
    let mut from = start_line;
    for (i, line) in lines.iter().enumerate() {
        buf.push(line);
        if buf.len() >= BLOCK_LINES {
            parts.push(CodePart {
                from,
                to: start_line + i,
                code: buf.join("\n"),
            });
            buf.clear();
            from = start_line + i + 1;
        }
    }
    if !buf.is_empty() {
        parts.push(CodePart {
            from,
            to: start_line + lines.len() - 1,
            code: buf.join("\n"),
        });
    }
    parts
}

#[derive(Debug, Clone, PartialEq)]
pub struct LangInfo {
    pub name: String,
    pub r#type: String,
    pub mime: &'static str,
    pub hash: bool,
    pub plain: bool,
}

/// Port of `langOf`: maps a file name to language metadata by extension.
pub fn lang_of(file: &str) -> LangInfo {
    let ext = file.rsplit('.').next().unwrap_or("").to_lowercase();
    let ext = if file.contains('.') {
        ext
    } else {
        String::new()
    };
    let e = ext.as_str();
    let info = |name: &str, r#type: &str, mime: &'static str, hash: bool, plain: bool| LangInfo {
        name: name.to_string(),
        r#type: r#type.to_string(),
        mime,
        hash,
        plain,
    };
    match e {
        "js" => info(
            "JavaScript",
            "Source code",
            "application/javascript",
            false,
            false,
        ),
        "mjs" => info(
            "JavaScript",
            "Source code (ES module)",
            "application/javascript",
            false,
            false,
        ),
        "cjs" => info(
            "JavaScript",
            "Source code (CommonJS)",
            "application/javascript",
            false,
            false,
        ),
        "ts" => info(
            "TypeScript",
            "Source code",
            "application/typescript",
            false,
            false,
        ),
        "json" => info("JSON", "Data", "application/json", false, false),
        "sh" => info("Shell", "Shell script", "text/x-shellscript", true, false),
        "py" => info("Python", "Source code", "text/x-python", true, false),
        "yml" | "yaml" => info("YAML", "Configuration", "text/yaml", true, false),
        "toml" => info("TOML", "Configuration", "application/toml", true, false),
        "ini" => info("INI", "Configuration", "text/plain", true, false),
        "css" => info("CSS", "Stylesheet", "text/css", false, false),
        "html" => info("HTML", "Markup", "text/html", false, true),
        "xml" => info("XML", "Markup", "application/xml", false, true),
        "sql" => info("SQL", "Query script", "application/sql", false, true),
        "md" => info("Markdown", "Document", "text/markdown", false, true),
        "txt" => info("Text", "Plain text", "text/plain", false, true),
        "env" => info("Env", "Environment config", "text/plain", false, true),
        _ => {
            let name = if e.is_empty() {
                "Text".to_string()
            } else {
                e.to_uppercase()
            };
            info(&name, "Text", "text/plain", false, true)
        }
    }
}

/// Port of `formatSize` (note: 1 decimal for KB, 2 for MB, unlike format_bytes).
pub fn format_size(n: u64) -> String {
    if n < 1024 {
        format!("{n} B")
    } else if n < 1_048_576 {
        format!("{:.1} KB", n as f64 / 1024.0)
    } else {
        format!("{:.2} MB", n as f64 / 1_048_576.0)
    }
}

/// Port of `formatMode`: symbolic rwx plus octal, e.g. `rw-r--r-- (644)`.
pub fn format_mode(mode: u32) -> String {
    let bits = mode & 0o777;
    let sym: String = format!("{bits:03o}")
        .chars()
        .map(|d| {
            let n = d.to_digit(8).unwrap();
            format!(
                "{}{}{}",
                if n & 4 > 0 { "r" } else { "-" },
                if n & 2 > 0 { "w" } else { "-" },
                if n & 1 > 0 { "x" } else { "-" }
            )
        })
        .collect();
    format!("{sym} ({bits:o})")
}

/// Port of `signature`: hex dump of the first 8 bytes plus a content note.
pub fn signature(buf: &[u8]) -> String {
    let hex = buf
        .iter()
        .take(8)
        .map(|b| format!("{b:02X}"))
        .collect::<Vec<_>>()
        .join(" ");
    let note = if buf.len() >= 3 && buf[0] == 0xEF && buf[1] == 0xBB && buf[2] == 0xBF {
        "UTF-8 BOM"
    } else if buf.len() >= 2 && buf[0] == 0x23 && buf[1] == 0x21 {
        "shebang script"
    } else if !buf.is_empty() && (buf[0] == 0x7B || buf[0] == 0x5B) {
        "JSON-like"
    } else if !buf.is_empty() && buf[0] == 0x3C {
        "markup"
    } else {
        "plain text"
    };
    format!("{hex} ({note})")
}

/// Port of `ago`, made pure by taking the current time explicitly.
pub fn ago(now_ms: u64, ts_ms: u64) -> String {
    let s = now_ms.saturating_sub(ts_ms) / 1000;
    if s < 60 {
        "just now".into()
    } else if s < 3600 {
        format!("{}m ago", s / 60)
    } else if s < 86400 {
        format!("{}h ago", s / 3600)
    } else if s < 2_592_000 {
        format!("{}d ago", s / 86_400)
    } else {
        format!("{}mo ago", s / 2_592_000)
    }
}

pub fn list_of(arr: &[String], max: usize) -> String {
    if arr.len() <= max {
        arr.join(", ")
    } else {
        format!("{} +{} more", arr[..max].join(", "), arr.len() - max)
    }
}

fn count(code: &str, re: &Regex) -> usize {
    re.find_iter(code).count()
}

/// Port of `indentStyle`.
pub fn indent_style(lines: &[String]) -> String {
    let mut tabs = 0usize;
    let mut spaces = 0usize;
    let mut prev = 0usize;
    let mut diffs: Vec<(usize, usize)> = Vec::new();
    for l in lines {
        if l.trim().is_empty() {
            continue;
        }
        let lead_len = l.len() - l.trim_start_matches([' ', '\t']).len();
        let lead = &l[..lead_len];
        if lead.starts_with('\t') {
            tabs += 1;
        } else if !lead.is_empty() {
            spaces += 1;
            let d = lead_len.abs_diff(prev);
            if [2, 3, 4, 8].contains(&d) {
                if let Some(e) = diffs.iter_mut().find(|(k, _)| *k == d) {
                    e.1 += 1;
                } else {
                    diffs.push((d, 1));
                }
            }
            prev = lead_len;
            continue;
        }
        if !lead.starts_with('\t') {
            prev = 0;
        }
    }
    if tabs == 0 && spaces == 0 {
        return "None".into();
    }
    if tabs > 0 && spaces > 0 && (tabs.min(spaces) as f64 / (tabs + spaces) as f64) > 0.05 {
        return format!("Mixed ({tabs} tab, {spaces} space lines)");
    }
    if tabs > spaces {
        return "Tabs".into();
    }
    diffs.sort_by_key(|b| std::cmp::Reverse(b.1));
    diffs
        .first()
        .map(|(d, _)| format!("{d} spaces"))
        .unwrap_or_else(|| "Spaces".into())
}

/// Port of `textStats`. Comment detection avoids lookahead (unsupported by the
/// `regex` crate) with an explicit predicate.
pub fn text_stats(lines: &[String], lang: &LangInfo, body: &str) -> Vec<(String, String)> {
    static RE_TRAILING: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"[ \t]+$").unwrap());
    static RE_NON_ASCII: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"[\u{0080}-\u{FFFF}]").unwrap());
    let cm: Option<fn(&str) -> bool> = if lang.plain || lang.name == "JSON" {
        None
    } else if lang.hash {
        Some(|l: &str| {
            let t = l.trim_start();
            t.starts_with('#') && !t[1..].starts_with('!')
        })
    } else {
        Some(|l: &str| {
            let t = l.trim_start();
            t.starts_with("//") || t.starts_with("/*") || t.starts_with('*')
        })
    };
    let mut longest = 0usize;
    let mut longest_at = 1usize;
    let mut sum = 0usize;
    let mut filled = 0usize;
    let mut trailing = 0usize;
    let mut comments = 0usize;
    for (i, l) in lines.iter().enumerate() {
        if l.len() > longest {
            longest = l.len();
            longest_at = i + 1;
        }
        if !l.trim().is_empty() {
            filled += 1;
            sum += l.len();
        }
        if RE_TRAILING.is_match(l) {
            trailing += 1;
        }
        if let Some(f) = cm {
            if f(l) {
                comments += 1;
            }
        }
    }
    let mut rows = vec![
        (
            "Longest line".to_string(),
            format!("{longest} chars (line {longest_at})"),
        ),
        (
            "Avg line length".to_string(),
            format!("{} chars", sum.checked_div(filled).unwrap_or(0)),
        ),
    ];
    if cm.is_some() {
        rows.push((
            "Comment lines".to_string(),
            format!("{comments} ({}%)", comments * 100 / lines.len().max(1)),
        ));
    }
    rows.push(("Indentation".to_string(), indent_style(lines)));
    rows.push((
        "Trailing whitespace".to_string(),
        if trailing > 0 {
            format!("{trailing} line{}", if trailing > 1 { "s" } else { "" })
        } else {
            "None".into()
        },
    ));
    rows.push((
        "Final newline".to_string(),
        if body.ends_with('\n') {
            "Yes".into()
        } else {
            "No".into()
        },
    ));
    let non_ascii = count(body, &RE_NON_ASCII);
    if non_ascii > 0 {
        rows.push(("Non-ASCII chars".to_string(), non_ascii.to_string()));
    }
    rows
}

static NODE_BUILTINS: &[&str] = &[
    "assert",
    "buffer",
    "child_process",
    "cluster",
    "console",
    "constants",
    "crypto",
    "dgram",
    "dns",
    "domain",
    "events",
    "fs",
    "http",
    "http2",
    "https",
    "inspector",
    "module",
    "net",
    "os",
    "path",
    "perf_hooks",
    "process",
    "punycode",
    "querystring",
    "readline",
    "repl",
    "stream",
    "string_decoder",
    "sys",
    "timers",
    "tls",
    "trace_events",
    "tty",
    "url",
    "util",
    "v8",
    "vm",
    "worker_threads",
    "zlib",
];

#[derive(Debug, Default, PartialEq)]
pub struct ImportSources {
    pub builtin: Vec<String>,
    pub external: Vec<String>,
    pub local: Vec<String>,
}

fn push_unique(v: &mut Vec<String>, s: String) {
    if !v.contains(&s) {
        v.push(s);
    }
}

/// Port of `importSources`.
pub fn import_sources(code: &str) -> ImportSources {
    static RE: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#"(?m)\bfrom\s+["']([^"']+)["']|\brequire\(\s*["']([^"']+)["']\s*\)|\bimport\(\s*["']([^"']+)["']\s*\)|^\s*import\s+["']([^"']+)["']"#).unwrap()
    });
    let mut out = ImportSources::default();
    for c in RE.captures_iter(code) {
        let spec = (1..=4).find_map(|n| c.get(n)).map(|m| m.as_str());
        let Some(spec) = spec else { continue };
        if spec.starts_with('.') || spec.starts_with('/') {
            push_unique(&mut out.local, spec.to_string());
        } else if spec.starts_with("node:") || NODE_BUILTINS.contains(&spec) {
            push_unique(&mut out.builtin, spec.to_string());
        } else if let Some(stripped) = spec.strip_prefix('@') {
            let pkg = stripped.split('/').take(2).collect::<Vec<_>>().join("/");
            push_unique(&mut out.external, format!("@{pkg}"));
        } else {
            let pkg = spec.split('/').next().unwrap_or(spec);
            push_unique(&mut out.external, pkg.to_string());
        }
    }
    out
}

/// Port of `jsInsights`.
pub fn js_insights(code: &str) -> Vec<(String, String)> {
    static RE_ESM: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"(?m)^\s*(?:import|export)\s").unwrap());
    static RE_CJS: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"\brequire\(|module\.exports|\bexports\.").unwrap());
    static RE_IMPORT: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#"(?m)^\s*import\s[^;]*?from\s|^\s*import\s+["']|\brequire\("#).unwrap()
    });
    static RE_EXPORT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?m)^\s*export\s").unwrap());
    static RE_MEXPORTS: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"module\.exports\s*=").unwrap());
    static RE_DEFAULT: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"(?m)^\s*export\s+default\s+(?:async\s+)?(?:function\s*\*?\s*|class\s+)?(\w+)?")
            .unwrap()
    });
    static RE_CLASS: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"(?m)^\s*(?:export\s+)?(?:default\s+)?class\s+\w+").unwrap());
    static RE_FN: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\bfunction\b|=>").unwrap());
    static RE_ASYNC: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\basync\b").unwrap());
    static RE_TODO: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"\b(?:TODO|FIXME|HACK|XXX)\b").unwrap());

    let esm = RE_ESM.is_match(code);
    let cjs = RE_CJS.is_match(code);
    let mut rows = vec![(
        "Module system".to_string(),
        if esm && cjs {
            "Mixed (ESM + CommonJS)".into()
        } else if esm {
            "ES Module".into()
        } else if cjs {
            "CommonJS".into()
        } else {
            "Script".into()
        },
    )];
    let src = import_sources(code);
    let total = src.builtin.len() + src.external.len() + src.local.len();
    rows.push(("Imports".to_string(), count(code, &RE_IMPORT).to_string()));
    if total > 0 {
        rows.push((
            "Import sources".to_string(),
            format!(
                "{} built-in, {} external, {} local",
                src.builtin.len(),
                src.external.len(),
                src.local.len()
            ),
        ));
        if !src.external.is_empty() {
            rows.push(("External packages".to_string(), list_of(&src.external, 5)));
        }
        if !src.builtin.is_empty() {
            rows.push(("Built-in modules".to_string(), list_of(&src.builtin, 5)));
        }
        if !src.local.is_empty() {
            rows.push(("Local imports".to_string(), list_of(&src.local, 5)));
        }
    }
    let named = count(code, &RE_EXPORT) + if RE_MEXPORTS.is_match(code) { 1 } else { 0 };
    rows.push(("Exports".to_string(), named.to_string()));
    let def = RE_DEFAULT.captures(code).map(|c| {
        c.get(1)
            .map(|m| m.as_str().to_string())
            .unwrap_or_else(|| "anonymous".into())
    });
    rows.push((
        "Default export".to_string(),
        match def {
            Some(name) => format!("Yes ({name})"),
            None if RE_MEXPORTS.is_match(code) => "module.exports".into(),
            None => "No".into(),
        },
    ));
    rows.push(("Classes".to_string(), count(code, &RE_CLASS).to_string()));
    rows.push(("Functions".to_string(), format!("~{}", count(code, &RE_FN))));
    rows.push((
        "Async functions".to_string(),
        count(code, &RE_ASYNC).to_string(),
    ));
    let todo = count(code, &RE_TODO);
    if todo > 0 {
        rows.push(("TODO / FIXME".to_string(), todo.to_string()));
    }
    rows
}

fn depth_of(v: &Value) -> usize {
    match v {
        Value::Object(m) => 1 + m.values().map(depth_of).max().unwrap_or(0),
        Value::Array(a) => 1 + a.iter().map(depth_of).max().unwrap_or(0),
        _ => 0,
    }
}

/// Port of `insights`: per-extension analysis rows.
pub fn insights(code: &str, ext: &str) -> Vec<(String, String)> {
    static RE_HEADING: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?m)^#{1,6}\s").unwrap());
    static RE_LINK: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\[[^\]]+\]\([^)]+\)").unwrap());
    static RE_FENCE: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?m)^\s*```").unwrap());
    static RE_SH_FN: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"(?m)^\s*(?:function\s+\w+|\w+\s*\(\s*\)\s*\{)").unwrap());
    static RE_PY_IMPORT: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"(?m)^\s*(?:import|from)\s").unwrap());
    static RE_PY_DEF: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"(?m)^\s*(?:async\s+)?def\s").unwrap());
    static RE_PY_CLASS: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?m)^\s*class\s").unwrap());
    static RE_YML_KEY: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"(?m)^[A-Za-z_][\w-]*:").unwrap());
    static RE_ENV_VAR: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"(?m)^\s*[A-Za-z_]\w*=").unwrap());

    match ext {
        "js" | "mjs" | "cjs" | "ts" => js_insights(code),
        "json" => {
            let mut rows = Vec::new();
            match serde_json::from_str::<Value>(code) {
                Ok(j) => {
                    rows.push(("Valid JSON".to_string(), "Yes".into()));
                    rows.push(("Max depth".to_string(), depth_of(&j).to_string()));
                    match &j {
                        Value::Array(a) => rows.push(("Items".to_string(), a.len().to_string())),
                        Value::Object(o) => {
                            rows.push(("Top-level keys".to_string(), o.len().to_string()));
                            if let (Some(n), Some(v)) = (
                                o.get("name").and_then(Value::as_str),
                                o.get("version").and_then(Value::as_str),
                            ) {
                                rows.push(("Package".to_string(), format!("{n}@{v}")));
                            }
                            for key in ["type", "main", "license"] {
                                if let Some(val) = o.get(key).and_then(Value::as_str) {
                                    let label = match key {
                                        "type" => "Module type",
                                        "main" => "Main",
                                        _ => "License",
                                    };
                                    rows.push((label.to_string(), val.to_string()));
                                }
                            }
                            if let Some(node) = o
                                .get("engines")
                                .and_then(|e| e.get("node"))
                                .and_then(Value::as_str)
                            {
                                rows.push(("Node engine".to_string(), node.to_string()));
                            }
                            if let Some(scripts) = o.get("scripts").and_then(Value::as_object) {
                                let keys: Vec<String> = scripts.keys().cloned().collect();
                                rows.push((
                                    "Scripts".to_string(),
                                    format!("{}: {}", keys.len(), list_of(&keys, 4)),
                                ));
                            }
                            let dep = o
                                .get("dependencies")
                                .and_then(Value::as_object)
                                .map_or(0, |d| d.len());
                            let dev = o
                                .get("devDependencies")
                                .and_then(Value::as_object)
                                .map_or(0, |d| d.len());
                            if dep + dev > 0 {
                                rows.push((
                                    "Dependencies".to_string(),
                                    format!("{dep} prod, {dev} dev"),
                                ));
                                if let Some(d) = o.get("dependencies").and_then(Value::as_object) {
                                    let pkgs: Vec<String> = d.keys().cloned().collect();
                                    if !pkgs.is_empty() {
                                        rows.push(("Prod packages".to_string(), list_of(&pkgs, 5)));
                                    }
                                }
                            }
                        }
                        _ => {}
                    }
                }
                Err(e) => rows.push((
                    "Valid JSON".to_string(),
                    format!("No: {}", e.to_string().chars().take(60).collect::<String>()),
                )),
            }
            rows
        }
        "md" => vec![
            ("Headings".to_string(), count(code, &RE_HEADING).to_string()),
            ("Links".to_string(), count(code, &RE_LINK).to_string()),
            (
                "Code blocks".to_string(),
                (count(code, &RE_FENCE) / 2).to_string(),
            ),
        ],
        "sh" => {
            let mut rows = Vec::new();
            if code.starts_with("#!") {
                rows.push((
                    "Shebang".to_string(),
                    code.lines().next().unwrap_or("").chars().take(60).collect(),
                ));
            }
            rows.push(("Functions".to_string(), count(code, &RE_SH_FN).to_string()));
            rows
        }
        "py" => vec![
            (
                "Imports".to_string(),
                count(code, &RE_PY_IMPORT).to_string(),
            ),
            ("Functions".to_string(), count(code, &RE_PY_DEF).to_string()),
            ("Classes".to_string(), count(code, &RE_PY_CLASS).to_string()),
        ],
        "yml" | "yaml" => vec![(
            "Top-level keys".to_string(),
            count(code, &RE_YML_KEY).to_string(),
        )],
        "env" => vec![(
            "Variables".to_string(),
            count(code, &RE_ENV_VAR).to_string(),
        )],
        _ => Vec::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn segs(v: &[&str]) -> Vec<String> {
        v.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn parse_target_plain_and_ranges() {
        let t = parse_target(&segs(&["src", "main.ts"]));
        assert_eq!(t.segs, segs(&["src", "main.ts"]));
        assert_eq!(t.range, None);

        let t = parse_target(&segs(&["src", "main.ts:10-60"]));
        assert_eq!(t.segs, segs(&["src", "main.ts"]));
        assert_eq!(t.range, Some((10, 60)));

        let t = parse_target(&segs(&["main.ts:42"]));
        assert_eq!(t.segs, segs(&["main.ts"]));
        assert_eq!(t.range, Some((42, 42)));
    }

    #[test]
    fn split_parts_blocks_and_remainder() {
        let lines: Vec<String> = (0..1201).map(|i| format!("line{i}")).collect();
        let parts = split_parts(&lines, 1);
        assert_eq!(parts.len(), 3);
        assert_eq!((parts[0].from, parts[0].to), (1, 500));
        assert_eq!((parts[1].from, parts[1].to), (501, 1000));
        assert_eq!((parts[2].from, parts[2].to), (1001, 1201));
        assert_eq!(parts[2].code.lines().count(), 201);

        let one = split_parts(&segs(&["a", "b"]), 5);
        assert_eq!(one.len(), 1);
        assert_eq!((one[0].from, one[0].to), (5, 6));
    }

    #[test]
    fn lang_and_format_helpers() {
        assert_eq!(lang_of("x.TS").name, "TypeScript");
        assert_eq!(lang_of("noext").name, "Text");
        assert_eq!(lang_of("data.unknownext").r#type, "Text");
        assert_eq!(format_size(512), "512 B");
        assert_eq!(format_size(2048), "2.0 KB");
        assert_eq!(format_size(5 * 1024 * 1024), "5.00 MB");
        assert_eq!(format_mode(0o644), "rw-r--r-- (644)");
        assert_eq!(format_mode(0o755), "rwxr-xr-x (755)");
        assert_eq!(
            signature(b"#!/bin/sh\n"),
            "23 21 2F 62 69 6E 2F 73 (shebang script)"
        );
        assert_eq!(signature(b"{\"a\":1}"), "7B 22 61 22 3A 31 7D (JSON-like)");
        assert_eq!(signature(b"hello"), "68 65 6C 6C 6F (plain text)");
        assert_eq!(ago(1_000_000, 1_000_000), "just now");
        assert_eq!(ago(1_000_000 + 5 * 60_000, 1_000_000), "5m ago");
        assert_eq!(ago(1_000_000 + 3 * 3_600_000, 1_000_000), "3h ago");
        assert_eq!(ago(1_000_000 + 2 * 86_400_000, 1_000_000), "2d ago");
    }

    #[test]
    fn import_sources_classify() {
        let src = import_sources("import fs from \"node:fs\";\nimport x from \"@scope/pkg/sub\";\nrequire(\"lodash\");\nimport \"./local\";\nfrom 'path';");
        assert!(src.builtin.contains(&"node:fs".to_string()));
        assert!(src.builtin.contains(&"path".to_string()));
        assert_eq!(
            src.external,
            vec!["@scope/pkg".to_string(), "lodash".to_string()]
        );
        assert_eq!(src.local, vec!["./local".to_string()]);
    }

    #[test]
    fn js_insights_rows() {
        let rows = js_insights(
            "import fs from 'node:fs';\nexport default function main() {}\n// TODO fix\n",
        );
        let get = |k: &str| rows.iter().find(|(a, _)| a == k).map(|(_, b)| b.clone());
        assert_eq!(get("Module system").as_deref(), Some("ES Module"));
        assert_eq!(get("Default export").as_deref(), Some("Yes (main)"));
        assert_eq!(get("TODO / FIXME").as_deref(), Some("1"));
    }

    #[test]
    fn insights_json_md_env() {
        let rows = insights(
            "{\"name\":\"x\",\"version\":\"1.0.0\",\"dependencies\":{\"a\":\"1\"}}",
            "json",
        );
        let get = |k: &str| rows.iter().find(|(a, _)| a == k).map(|(_, b)| b.clone());
        assert_eq!(get("Valid JSON").as_deref(), Some("Yes"));
        assert_eq!(get("Package").as_deref(), Some("x@1.0.0"));
        assert_eq!(get("Dependencies").as_deref(), Some("1 prod, 0 dev"));
        assert!(insights("not json{", "json")[0].1.starts_with("No:"));

        let md = insights("# Title\n[a](b)\n```\nx\n```\n", "md");
        assert_eq!(md[0].1, "1");
        assert_eq!(md[1].1, "1");
        assert_eq!(md[2].1, "1");

        let env = insights("A=1\n# c\nB=2\n", "env");
        assert_eq!(env[0].1, "2");
    }

    #[test]
    fn text_stats_and_indent() {
        let lang = lang_of("x.py");
        let lines = segs(&["def f():", "    return 1  ", "# comment", ""]);
        let rows = text_stats(&lines, &lang, "def f():\n    return 1  \n# comment\n");
        let get = |k: &str| {
            rows.iter()
                .find(|(a, _)| a == k)
                .map(|(_, b)| b.clone())
                .unwrap()
        };
        assert_eq!(get("Longest line"), "14 chars (line 2)");
        assert_eq!(get("Comment lines"), "1 (25%)");
        assert_eq!(get("Indentation"), "4 spaces");
        assert_eq!(get("Trailing whitespace"), "1 line");
        assert_eq!(get("Final newline"), "Yes");

        assert_eq!(indent_style(&segs(&["a", "\tb", "\tc"])), "Tabs");
        assert_eq!(indent_style(&segs(&["a", "b"])), "None");
        assert_eq!(indent_style(&segs(&["a", "  b", "    c"])), "2 spaces");
    }
}
