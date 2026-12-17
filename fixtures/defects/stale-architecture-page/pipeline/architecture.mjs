// The example project's generator. The page above still lists a module the code no
// longer has, so its region differs from this render.
export const sources = [];

export async function read() {
  return { modules: [{ Module: 'invoices', Path: 'src/invoices' }] };
}

export function render(facts) {
  const rows = facts.modules.map((m) => `| ${m.Module} | ${m.Path} |`);
  return { modules: ['| Module | Path |', '|---|---|', ...rows].join('\n') };
}
