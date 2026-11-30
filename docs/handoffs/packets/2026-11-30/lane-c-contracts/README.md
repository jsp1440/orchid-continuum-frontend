# Lane C contract snapshots for Lane D (reference copies, not the source)

Byte-identical copies of two files from `jsp1440/orchid-calyx-backend` at commit
`c026fcea4b525ba95c2958de5a2136c71f8d7782` (branch
`claude/lane-c-featured-genus-20261130`, an unmerged draft):

| File | sha256 |
|---|---|
| `featured-genus-selection.v1.json` | `5930ef7d1e7cebccea77fa3e253eaa2c28c83e8a7104ffb6b770de84acf2dfa1` |
| `species-dossier-evidence-manifest.v1.json` | `f941f7d7ce5fa195b120273e28ae88645c52078a7e6ba92f74c0252b36687a1a` |

They are here because the Lane D worker is scoped to this repository. The backend is
the source; these copies will drift if the backend files change. At that commit the
producers are pure functions and nothing is mounted on a route, and the contracts were
BUILT only (no tests, no independent check yet).
