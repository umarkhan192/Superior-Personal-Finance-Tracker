// No npm dependencies. Files execute in a single private scope in this order.
import {readFileSync, writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {renderDemo} from "./demo/render.mjs";
import {Script} from "node:vm";

const js = [
  "app/money","app/calculations","app/runtime","app/query",
  "features/auth","features/transactions","features/budgets","features/calculator",
  "features/planner","features/recurring","features/reports","features/reminders",
  "features/account","features/guide","features/summary","features/activity",
  "ui/toasts","ui/loading","ui/network","ui/chart-values","ui/dashboard","ui/charts","ui/transactions",
  "ui/planner","ui/reports","ui/tools","ui/account",
  "features/calendar","features/comparison","features/allowance","features/student",
  "features/forecast","features/import","features/insights",
  "app/workspace","features/wallets","app/navigation","ui/actions","ui/modules","app/start"
];
const css = ["foundation","credits","feedback","layout","dashboard","records","insights","planning","mobile","type","studio","modules","guide","finish","handset","appearance","outlook","access","wallets"];
function join(parts, extension) {
  return parts.map(part => {
    const name = part + extension;
    return "\n/* --- " + name + " --- */\n" + readFileSync(new URL(name, import.meta.url), "utf8").replaceAll("\r\n","\n").trimEnd() + "\n";
  }).join("");
}
export function build() {
  const banner = "/* SUPERIOR Finance V9 · Phase 10. Generated from sft-src. Run node sft-src/build.mjs after source edits. */\n";
  const script = banner + '(() => {\n"use strict";\n' + join(js, ".js") + "\n})();\n";
  new Script(script);
  const part = name => readFileSync(new URL("assignment/" + name,import.meta.url),"utf8").replaceAll("\r\n","\n");
  const brief=part('../ai/prompt.mjs').replace('export function','function');
  const assignment = ('(() => {\n"use strict";\n' + brief+"\n"+["format","word","pagination","editor","visuals","assistant"].map(n=>part(n+".js")).join("\n") + "\n})();").replace("'/* WEB-CSS */'",()=>JSON.stringify(part("site.css")));
  new Script(assignment);
  const html = part("page.html").replace("/* FONT */",()=>part("../styles/type.css")).replace("/* THEME */",()=>part("editor.css")+"\n"+part("studio.css")).replace("/* PAPER */",()=>part("paper.css")).replace("/* APP */",()=>assignment);
  const style=banner + join(css.map(name => "styles/" + name), ".css");
  const demo=renderDemo(part("../../index.html"),style,script,html,part("../demo/sample.js"));
  return {"assignment.html":html,"script.js":script, "style.css":style,"demo.html":demo};
}
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const [name, content] of Object.entries(build())) {
    const path = new URL("../" + name, import.meta.url);
    if (process.argv.includes("--check")) {
      if (readFileSync(path, "utf8").replaceAll("\r\n","\n") !== content) throw Error("Stale bundle " + name);
    } else writeFileSync(path,content);
    console.log("PASS", name);
  }
}
