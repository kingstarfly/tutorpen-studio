import { ParentView } from './ParentView';
import { Studio } from './Studio';

export function App() {
  const parent = window.location.pathname.match(
    /^\/parent\/([a-z0-9]{8,32})\/?$/,
  );
  return parent ? <ParentView shareCode={parent[1]!} /> : <Studio />;
}
