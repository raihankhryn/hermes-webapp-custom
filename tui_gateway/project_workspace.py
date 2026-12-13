"""Name-only project creation under an explicitly configured, existing workspace root.

No client path is accepted. Existing directories are never adopted or overwritten.
The root directory lock serializes name checks with exclusive mkdir and registration.
"""
from __future__ import annotations

import contextlib
import logging
import os
from pathlib import Path

from hermes_cli import projects_db

try:
    import fcntl
except ImportError:  # The managed-directory operation needs POSIX dir-fd semantics.
    fcntl = None

_LOG = logging.getLogger(__name__)
_FORBIDDEN = frozenset('<>:"/\\|?*')
_RESERVED = {"con", "prn", "aux", "nul", *(f"com{i}" for i in range(1, 10)), *(f"lpt{i}" for i in range(1, 10))}


def workspace_name(raw: str) -> str:
    name = raw.strip()
    if (
        not name or name in {".", ".."} or name.endswith(".")
        or any(not char.isprintable() or char in _FORBIDDEN for char in name)
        or name.split(".", 1)[0].casefold() in _RESERVED
        or len(name.encode("utf-16-le")) // 2 > 25
    ):
        raise ValueError("Use a valid project name of 1–25 characters, without path separators or reserved characters")
    return name


@contextlib.contextmanager
def _locked_root(raw_root: str):
    if not raw_root or not isinstance(raw_root, str):
        raise ValueError("Project workspace root is not configured on this server")
    root = Path(raw_root)
    if not root.is_absolute() or root == Path(root.anchor) or ".." in root.parts:
        raise ValueError("Project workspace root must be an existing absolute directory")
    if fcntl is None or not hasattr(os, "O_DIRECTORY") or not hasattr(os, "O_NOFOLLOW"):
        raise ValueError("Managed project folders require POSIX directory support")
    flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
    descriptor = os.open(root.anchor, flags)
    try:
        # Open every component relative to an already open directory, never following links.
        for part in root.parts[1:]:
            child = os.open(part, flags, dir_fd=descriptor)
            os.close(descriptor)
            descriptor = child
        fcntl.flock(descriptor, fcntl.LOCK_EX)
        yield root, descriptor
    finally:
        os.close(descriptor)


def create_workspace_project(conn, raw_name: str, root_setting: str):
    """Create exactly one new directory and its native project row; no active-session move."""
    name = workspace_name(raw_name)
    with _locked_root(root_setting) as (root, descriptor):
        if any(project.name.casefold() == name.casefold() for project in projects_db.list_projects(conn, include_archived=True)):
            raise ValueError("A project with this name already exists")
        try:
            os.mkdir(name, mode=0o700, dir_fd=descriptor)
        except FileExistsError:
            raise ValueError("The project folder already exists; it was not changed") from None
        created = os.stat(name, dir_fd=descriptor, follow_symlinks=False)
        target = str(root / name)
        try:
            pid = projects_db.create_project(conn, name=name, folders=[target], primary_path=target)
        except Exception:
            # Only our still-empty directory is eligible for compensation. Never delete
            # another inode, user files, or a directory belonging to a committed project.
            current = os.stat(name, dir_fd=descriptor, follow_symlinks=False)
            if (current.st_dev, current.st_ino) == (created.st_dev, created.st_ino):
                try:
                    os.rmdir(name, dir_fd=descriptor)
                except OSError:
                    _LOG.warning("Workspace directory retained after failed project registration")
            raise
        return projects_db.get_project(conn, pid)
