import { checkBlueprint } from '../src/world/worldgen/generate';

const { edits, problems } = checkBlueprint();
if (problems.length) {
  console.error(`src/world/worldgen/edits.txt does not fit the generated world:\n${problems.map((problem) => `  ${problem}`).join('\n')}`);
  process.exit(1);
}
console.log(`edits.txt: ${edits.length} edits fit the generated world`);
