import ts from "typescript";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

function filesUnder(directory) {
  return readdirSync(directory,{withFileTypes:true}).flatMap(entry => {
    const path = join(directory,entry.name);
    if (entry.isDirectory()) return filesUnder(path);
    return /\.(?:[cm]?[jt]sx?)$/.test(entry.name) ? [{ name:path, text:readFileSync(path,"utf8") }] : [];
  });
}

function stringValue(node) {
  return node && ts.isStringLiteral(node) ? node.text : undefined;
}
const directive = statement => ts.isExpressionStatement(statement) && stringValue(statement.expression) === "use server";
const exported = node => node.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword);

export function verifyOriginCoverage(sources, testSource) {
  const actions = new Set();
  const commands = new Map();
  const expected = new Set();
  for (const {name,text} of sources) {
    const tree = ts.createSourceFile(name,text,ts.ScriptTarget.Latest,true);
    const route = /(?:^|[\\/])route\.[jt]sx?$/.test(name);
    const serverModule = tree.statements.some(directive);
    const collect = node => {
      if (ts.isBlock(node) && node.statements.some(directive)) {
        throw new Error("Inline Server Action requires a named module export and origin coverage: " + name);
      }
      ts.forEachChild(node,collect);
    };
    collect(tree);
    function addAction(action) {
      if (actions.has(action)) throw new Error("Use a unique mutation export name: " + action);
      actions.add(action);
    }
    for (const statement of tree.statements) {
      if ((serverModule || route) && (ts.isExportDeclaration(statement) || ts.isExportAssignment(statement))) {
        throw new Error("Server Action re-exports/default exports require a named form coverage entry: " + name);
      }
      if (!exported(statement)) continue;
      if (serverModule && ts.isFunctionDeclaration(statement) && !statement.name) {
        throw new Error("Use a named Server Action with origin coverage: " + name);
      }
      if (ts.isFunctionDeclaration(statement) && statement.name) {
        const action = statement.name.text;
        if (serverModule) addAction(action);
        if (route && /^(?:POST|PUT|PATCH|DELETE)$/.test(action)) expected.add(name.replaceAll("\\","/") + ":" + action);
      }
      if (ts.isVariableStatement(statement)) for (const declaration of statement.declarationList.declarations) {
        if (!ts.isIdentifier(declaration.name)) {
          if (serverModule) throw new Error("Unhandled Server Action export: " + name);
          continue;
        }
        const action = declaration.name.text;
        if (serverModule) addAction(action);
        if (route && /^(?:POST|PUT|PATCH|DELETE)$/.test(action)) expected.add(name.replaceAll("\\","/") + ":" + action);
        if (!action.endsWith("Commands")) continue;
        let initializer = declaration.initializer;
        if (initializer && ts.isAsExpression(initializer)) initializer = initializer.expression;
        if (!initializer || !ts.isArrayLiteralExpression(initializer) || initializer.elements.some(item => !stringValue(item))) {
          throw new Error("Declare command lists as literal exported arrays: " + name);
        }
        commands.set(action.replace(/Commands$/,"Action"),initializer.elements.map(stringValue));
      }
    }
  }
  for (const [action] of commands) if (!actions.has(action)) throw new Error("No matching Server Action for command list: " + action);
  for (const action of actions) {
    const list = commands.get(action);
    if (list) for (const command of list) expected.add(action + ":" + command);
    else expected.add(action);
  }
  const covered = new Set();
  const tests = ts.createSourceFile("postgres.integration.mjs",testSource,ts.ScriptTarget.Latest,true);
  function visit(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "checkMutation") {
      const label = stringValue(node.arguments[0]);
      if (!label || covered.has(label)) throw new Error("Use a unique literal checkMutation label");
      covered.add(label);
    }
    ts.forEachChild(node,visit);
  }
  visit(tests);
  const missing = [...expected].filter(item => !covered.has(item));
  const unknown = [...covered].filter(item => !expected.has(item));
  if (missing.length || unknown.length) throw new Error("Origin coverage mismatch. Missing [" + missing.join(", ") + "], unknown [" + unknown.join(", ") + "].");
  return expected.size;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const count = verifyOriginCoverage(["app","server","src"].flatMap(filesUnder),readFileSync("test/postgres.integration.mjs","utf8"));
    console.log("Origin coverage guard matched " + count + " production mutation checks");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
