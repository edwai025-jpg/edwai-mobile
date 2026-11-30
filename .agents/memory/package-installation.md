---
name: Package installation verification
description: Verify physical dependency installation separately from lockfile updates.
---

Do not assume a successful package installation response means the running workspace has the new packages. Verify a resolved package version or symlink before running compatibility checks.

**Why:** The package installation interface updated the lockfile successfully while this workspace's dependency symlinks still pointed at the previous vulnerable versions. Synchronizing the workspace installation was necessary before testing.

**How to apply:** After dependency remediation, check both the lockfile audit and actual installed versions. Preserve the minimum-release-age protection and use the latest mature compatible release rather than exempting a newer release from that protection.

When Expo recommends an exact native dependency version, preserve that exact pin rather than the caret range its installer may write.

**Why:** Expo's alignment command can install the correct version but write a caret range, allowing a subsequent dependency refresh to select a native minor release that differs from Expo Go's bundled module.

**How to apply:** Compare the resulting manifest ranges with Expo's recommendations after alignment, not just the installed versions. Keep the exact-version recommendation exact.

For artifact-scoped dependencies in this pnpm workspace, the package callback cannot currently target an artifact: it runs at the root and rejects workspace flags as package names. Update the artifact manifest and synchronize with the workspace's normal pnpm installation instead.

**Why:** Supplying an artifact directory was ignored, and passing filter flags was rejected; adding native Expo modules otherwise attempted an unintended root installation.

**How to apply:** Read the package-management instructions first, preserve Expo's bundled-version constraints, and verify the artifact's resolved packages after installation. Check for unrelated tool-generated configuration changes.

Check where pnpm stages its own version bootstrap when its tool cache lives inside the workspace.

**Why:** Version switching repeatedly tried to install pnpm as a nested workspace member, causing timeouts. A self-update also rewrote workspace configuration and the lockfile rather than isolating the tool installation.

**How to apply:** Preserve a valid project pin, keep manager bootstrap separate from application dependency installation, and inspect diffs before proceeding. Restore bootstrap-only changes instead of accepting unrelated lockfile or security-policy rewrites.
