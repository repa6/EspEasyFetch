// Builds the files that go on the ESP from the readable sources, as small as possible:
//   Test/test.css + Test/test.js + fetch.html (page markup)  ->  fetch.min.html, fetch.htm.gz
//   futng.html                                               ->  futng.htm.gz
//   fut.src.esp                                              ->  fut.esp
// It also refreshes the inline style and script in fetch.html.
// Run: cd tools && npm ci && npm run build
import fs from "fs";
import zopfli from "@gfx/zopfli";
import * as lightning from "lightningcss";
import { minify as terser } from "terser";
import { minify as htmlMin } from "html-minifier-terser";

const file = name => new URL("../" + name, import.meta.url);
const read = name => fs.readFileSync(file(name), "utf8");
const write = (name, data) => {
    fs.writeFileSync(file(name), data);
    const size = Buffer.byteLength(data);
    console.log(name.padEnd(16), String(size).padStart(6), /gz$|\.esp$/.test(name) ? blocks(size) + " x 4 KB on LittleFS" : "");
};

// Flash blocks a file takes on LittleFS: up to 512 bytes it's kept with the file name, without
// a block; otherwise 4096 bytes each, less a few pointers at the start of all but the first.
function blocks(size) {
    if (size <= 512) return 0;
    let n = 0;
    for (let room = 0; room < size; n++) room += 4096 - (n ? 4 * (Math.log2(n & -n) + 1) : 0);
    return n;
}

// Oldest browsers the CSS must work in; keeps the -webkit- prefixes Safari needs
const dashboardTargets = { chrome: 90 << 16, firefox: 90 << 16, safari: 14 << 16, ios_saf: 14 << 16 };
// The heating page's pop-up is a <dialog>, which Safari has since 15.4 anyway; it also uses Array.at (Chrome 92)
const heatingTargets = { chrome: 92 << 16, firefox: 98 << 16, safari: 15 << 16 | 4 << 8, ios_saf: 15 << 16 | 4 << 8 };
const css = (code, targets = dashboardTargets) => lightning.transform({
    filename: "page.css", code: Buffer.from(code), minify: true, targets,
    exclude: lightning.Features.LightDark | lightning.Features.Colors
}).code.toString();

// Top-level names stay: inline handlers and efc.js use them
const js = async (code, options, format) => (await terser(code, { ecma: 2020, compress: { passes: 4, ecma: 2020, ...options }, mangle: true, format })).code;

const html = code => htmlMin(code, {
    collapseWhitespace: true, removeComments: true, removeAttributeQuotes: true,
    removeOptionalTags: true, collapseBooleanAttributes: true
});

// CSS variables get one-letter names, the most used first. Only names defined in the page are
// touched, so a "--i" in the script is safe; names that efc.js mentions are kept.
function shortVars(page, keep = "") {
    const count = {};
    for (const [, name] of page.matchAll(/[{;](--[a-z][\w-]*):/gi)) if (!keep.includes(name)) count[name] = 0;
    const names = /--[a-z][\w-]*/gi;
    for (const [name] of page.matchAll(names)) if (name in count) count[name]++;
    const letters = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const sorted = Object.keys(count).sort((a, b) => count[b] - count[a]);
    if (sorted.length > letters.length) throw new Error("more CSS variables than letters");
    return page.replace(names, name => name in count ? "--" + letters[sorted.indexOf(name)] : name);
}

// Indentation inside the script's HTML templates: gone between tags, one space elsewhere
const templates = code => code
    .replace(/>(?:\\n|\n)\s*(?=[<`])/g, ">")
    .replace(/`(?:\\n|\n)\s+</g, "`<")
    .replace(/(?:\\n|\n)\s*/g, " ")
    .replace(/;"(?=[ >])/g, '"');

const gzip = page => new Promise((resolve, reject) =>
    zopfli.gzip(Buffer.from(page), { numiterations: 200, blocksplittingmax: 0 }, (err, out) => err ? reject(err) : resolve(out)));

// Replaces the text between two markers; the markers must be there exactly once
function between(page, start, end, text) {
    const parts = page.split(start);
    if (parts.length !== 2 || !parts[1].includes(end)) throw new Error("no single " + start.trim());
    return parts[0] + start + text + parts[1].slice(parts[1].indexOf(end));
}

async function dashboard() {
    const style = css(read("Test/test.css"));
    const script = await js(read("Test/test.js"), { drop_console: true });
    let page = read("fetch.html");
    page = between(page, "<STYLE>\n", "\n</STYLE>", style);
    page = between(page, "<script>\n", "\n</script>", script);
    write("fetch.html", page);

    // the markup is minified around empty style and script tags, which are filled in afterwards
    let shell = between(page, "<STYLE>\n", "\n</STYLE>", "/*css*/");
    shell = between(shell, "<script>\n", "\n</script>", "/*js*/");
    shell = await html(shell);
    const min = shortVars(shell.replace(/\s*\/\*css\*\/\s*/, () => style).replace(/\s*\/\*js\*\/\s*/, () => templates(script)), read("Test/efc.js"));
    write("fetch.min.html", min);
    write("fetch.htm.gz", await gzip(min));
}

// Ids, classes and animations of the heating page that get one-letter names. Every whole word is
// replaced, in the style, markup and script alike, so list only words used for nothing else.
const HEATING_NAMES = ("heatHours heatBar tClose tNote tName hbStale hbRing histA histL thermo boiler flame icons "
    + "modes trend steps above below dhw temp goal room hours ring note").split(" ");
if (HEATING_NAMES.length > 26) throw new Error("more short names than letters");
const shortNames = page => page.replace(/[\w-]+/g, word => {
    const i = HEATING_NAMES.indexOf(word);
    return i < 0 ? word : String.fromCharCode(65 + i);
});
// 8.500 -> 8.5 in icons; the space between tags is all in flex or grid boxes
const markup = code => code.replace(/ d="[^"]*"/g, d => d.replace(/(\.\d*?[1-9])0+(?!\d)/g, "$1")).replace(/>\s+</g, "><");

async function heating() {
    const parts = read("futng.html").match(/^([^]*?<style>)([^]*?)(<\/style>[^]*?<script>)([^]*?)(<\/script>[^]*)$/);
    const page = await html(parts[1] + css(parts[2], heatingTargets) + markup(parts[3])
        + await js(parts[4], { inline: 0, reduce_funcs: false }, { quote_style: 1 }) + markup(parts[5]));
    write("futng.htm.gz", await gzip(shortNames(shortVars(page))));
}

// The room names stay on a line of their own, with a comment, so they can be edited in the output
async function wrapper() {
    const source = read("fut.src.esp");
    const rooms = source.match(/^futRooms = "[^"]*";$/m);
    if (!rooms) throw new Error("no futRooms line in fut.src.esp");
    const parts = source.replace(rooms[0], "").match(/^([^]*?<style>)([^]*?)(<\/style>[^]*?<script>)([^]*?)(<\/script>[^]*)$/);
    const page = await html(parts[1] + css(parts[2]) + parts[3] + "/*js*/" + parts[5]);
    const out = page.replace("/*js*/", () => "\n" + rooms[0] + "\n");
    const [head, tail] = [out.slice(0, out.indexOf("</script>")), out.slice(out.indexOf("</script>"))];
    const all = head + await js(parts[4]) + tail;
    // ESPEasy's template parser would act on these
    if (/[%[\]]/.test(all)) throw new Error("fut.esp must not contain % [ or ]");
    write("fut.esp", all);
}

await dashboard();
await heating();
await wrapper();
