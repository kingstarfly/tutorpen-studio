import {
  branchesOf,
  formatFraction,
  type Bar,
  type Branch,
} from '../shared/barModel';

function Node({ branch, root }: { branch: Branch; root: boolean }) {
  return (
    <li className={`branch${branch.taken ? ' is-taken' : ''}`}>
      <div className="branch-node">
        <strong className="handwriting">{branch.label}</strong>
        <span>
          {root
            ? 'the whole'
            : `${formatFraction(branch.share)} of the branch above`}
        </span>
      </div>
      {branch.children.length > 0 && (
        <ul>
          {branch.children.map((child, index) => (
            <Node key={index} branch={child} root={false} />
          ))}
        </ul>
      )}
    </li>
  );
}

// The branching view of the same bar: every shaded part branches off the
// whole it was taken from, and the remainder carries on as the next whole.
export function BranchTree({ bar }: { bar: Bar | undefined }) {
  if (!bar) return null;
  const tree = branchesOf(bar);
  return (
    <section className="branch-tree" aria-label="Branching model">
      <h3>Which whole?</h3>
      {tree.children.length === 0 ? (
        <p className="quiet">Shade a part off the bar and it branches here.</p>
      ) : (
        <ul className="branches">
          <Node branch={tree} root />
        </ul>
      )}
    </section>
  );
}
