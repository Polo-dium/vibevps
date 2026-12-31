import { tester } from "./test.mjs";
import { readFileSync, writeFileSync, watch, mkdirSync } from "node:fs";
import { buildSync } from "esbuild";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const lire = (nom) => readFileSync(nom, "utf8");
const ordre = [
  "brume",
  "rendu",
  "carte",
  "faune",
  "deplacement",
  "joueur",
  "mission",
  "boucle",
];
function construire() {
  const code = ordre.map((n) => lire("src/" + n + ".js")).join("\n;\n");
  if (process.argv.includes("--tester")) tester(code);
  const resultat = buildSync({
    stdin: { contents: code, sourcefile: "jeu.js", resolveDir: process.cwd() },
    bundle: true,
    write: false,
    format: "iife",
    minify: !process.argv.includes("--suivre"),
    legalComments: "inline",
  });
  const html = lire("interface.html")
    .replace("__AUDIO__", () => lire("repit.base64").trim())
    .replace("/*__JEU__*/", () => resultat.outputFiles[0].text);
  mkdirSync("dist", { recursive: true });
  writeFileSync("dist/Veilleurs-V12.html", html);
  console.log("Fichier prêt dans dist/Veilleurs-V12.html");
}
construire();
if (process.argv.includes("--suivre")) {
  let timer;
  for (const fichier of ["src", "interface.html", "repit.base64"])
    watch(fichier, () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          construire();
        } catch (err) {
          console.error(err.message);
        }
      }, 120);
    });
}
