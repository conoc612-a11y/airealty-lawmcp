import { existsSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = fileURLToPath(new URL("../../../", import.meta.url));
const localRoot = join(homedir(), "OneDrive", "바탕 화면", "AI Agent", "Agent 작업", "Airealty_K_LAW", "mcp");
const root = process.env.AIREALTY_LAW_ROOT || (existsSync(join(repositoryRoot, "src", "registry.js")) ? repositoryRoot : localRoot);
const dispatch = join(root, "src", "tool_dispatch.js");
const entry = existsSync(dispatch) ? dispatch : join(root, "src", "registry.js");
const usage = "article 법령명 조문 [YYYY-MM-DD] | cases 검색어 | case 판례ID | list | describe 도구명 | call 도구명 (JSON 표준입력)";

async function main() {
  const [command, ...args] = process.argv.slice(2);
  if (!existsSync(entry)) throw new Error("로컬 LawMCP 경로를 확인하세요. AIREALTY_LAW_ROOT로 지정할 수 있습니다.");
  // This is a one-shot process. Only its own requests and disk cache use these settings.
  process.env.LAWMCP_DRF_BASE = "https://www.law.go.kr/DRF/";
  process.env.LAWMCP_CACHE_DIR = join(tmpdir(), "airealty-law-skill");
  if (command === "labor") {
    const { main } = await import(pathToFileURL(join(root, "tools", "labor.js")).href);
    return main(args);
  }
  const { callTool, getTool, getToolList, TOOL_LIST, CATALOG_TOOLS } = await import(pathToFileURL(entry).href);
  const coreTools = () => getToolList ? getToolList() : TOOL_LIST;
  async function invoke(name, input) {
    const result = getTool(name) ? await callTool(name, input)
      : await callTool("toolbox", { action: "call", name, args: input });
    process.stdout.write(result.content[0].text + "\n");
    if (result.isError) process.exitCode = 1;
  }


  if (command === "article" && (args.length === 2 || args.length === 3)) {
    return invoke("article_get", {name: args[0], articles: [args[1]], asOf: args[2]});
  }
  if (command === "cases" && args.length === 1) {
    return invoke("source_search", {source: "precedent", field: "body", query: args[0], size: 5});
  }
  if (command === "case" && args.length === 1) {
    return invoke("source_get", {source: "precedent", id: args[0], mode: "full"});
  }
  if (command === "list" && !args.length) {
    const tools = [...coreTools(), ...CATALOG_TOOLS].map(({name, description}) => ({name, description}));
    console.log(JSON.stringify(tools));
    return;
  }
  if (command === "describe" && args.length === 1) {
    const core = coreTools().find(t => t.name === args[0]);
    if (!core) return invoke("toolbox", {action: "describe", name: args[0]});
    console.log(JSON.stringify(core));
    return;
  }
  if (command === "call" && args.length === 1) {
    const input = JSON.parse(readFileSync(0, "utf8").replace(/^\uFEFF/, ""));
    return invoke(args[0], input);
  }
  throw new Error(usage);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
