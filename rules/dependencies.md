# Dependency licence rules
<!-- layer: framework -->

These fire when someone adds, upgrades or removes a dependency, or edits the licences
the product allows.

- **A production dependency's licence is checked before it reaches the main branch.**
  Where the project keeps `allowed-licences.yaml` at its root, the framework checks read
  every npm lock file in the repository and fail on a production dependency whose
  licence the list does not allow, or that declares none, naming the package, its
  version and its licence. Development-only dependencies are not checked: they do not
  ship with the product. Only npm lock files are read. A project without the list is
  not checked.
- **Adding a licence or an exception to `allowed-licences.yaml` is the developer's
  decision. An agent never makes it**, not to turn a check green and not because a plan
  needs the dependency. It stops and puts to the developer the package, its licence, and
  what that licence would oblige the product to do. A licence that obliges a
  closed-source product to publish its source reaches the main branch only by that
  decision.
- **`THIRD-PARTY-NOTICES.md` credits every production dependency with its licence, and
  is generated, never edited by hand.** After a change to a lock file, install the
  dependencies, run `npm --prefix .tropis run notices` and commit the file with the
  change. The checks fail while it credits other packages, versions or licences than the
  lock files hold.
