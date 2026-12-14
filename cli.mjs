import { invoke, tools } from './tools.mjs';
import examples from './examples.json' with { type: 'json' };
const [name, input] = process.argv.slice(2);
try {
  if (!Object.hasOwn(tools, name)) throw Error('Choose ' + Object.keys(tools).join(', '));
  let arg = input;
  if (!arg) {
    arg = '';
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin) {
      arg += chunk;
      if (arg.length > 32000) throw Error('Input too long');
    }
  }
  const args = Object.hasOwn(examples, arg) ? examples[arg].hand : JSON.parse(arg);
  const result = await invoke(name, args);
  console.log(JSON.stringify(result, null, 2));
  if (result.error) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
