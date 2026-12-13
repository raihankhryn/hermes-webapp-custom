"""Name-only workspace creation through the actual project RPC and SQLite registry."""
from pathlib import Path

import pytest

from hermes_cli.config import atomic_config_write, load_config
from hermes_constants import get_hermes_home
from tui_gateway import server

pytestmark = pytest.mark.platforms("posix")


@pytest.fixture(autouse=True)
def bind_launch_home(monkeypatch):
    monkeypatch.setattr(server, "_hermes_home", get_hermes_home())


def configure_root(root: Path | str) -> None:
    config = load_config()
    config["webapp"]["project_workspace_root"] = str(root)
    atomic_config_write(get_hermes_home() / "config.yaml", config)


def test_create_workspace_makes_directory_and_registers_primary(tmp_path):
    root = tmp_path / "workspaces"
    root.mkdir()
    configure_root(root)
    result = server._methods["projects.create_workspace"](1, {"name": "Project Alpha"})
    assert "error" not in result, result.get("error")
    project = result["result"]["project"]
    target = root / "Project Alpha"
    assert target.is_dir()
    assert project["name"] == "Project Alpha"
    assert project["primary_path"] == str(target)
    assert project["folders"][0]["is_primary"] is True
    stored = server._methods["projects.get"](2, {"id": project["id"]})
    assert stored["result"]["project"]["primary_path"] == str(target)


@pytest.mark.parametrize("name", ["", "..", ".", "../escape", "a/b", "a\\\\b", "/absolute", "bad:name", "bad?name", "trailing.", "bad\x00name", "x" * 26])
def test_create_workspace_rejects_invalid_names_before_filesystem_write(tmp_path, name):
    root = tmp_path / "workspaces"
    root.mkdir()
    configure_root(root)
    response = server._methods["projects.create_workspace"](1, {"name": name})
    assert response["error"]["code"] == 5063
    assert list(root.iterdir()) == []
    assert server._methods["projects.list"](2, {})["result"]["projects"] == []


@pytest.mark.parametrize("kind", ["directory", "file", "symlink"])
def test_existing_path_is_never_adopted_or_changed(tmp_path, kind):
    root = tmp_path / "workspaces"
    root.mkdir()
    configure_root(root)
    target = root / "Existing"
    if kind == "directory":
        target.mkdir()
        (target / "keep.txt").write_text("keep")
    elif kind == "file":
        target.write_text("keep")
    else:
        outside = tmp_path / "outside"
        outside.mkdir()
        target.symlink_to(outside, target_is_directory=True)
    before = target.lstat()
    response = server._methods["projects.create_workspace"](1, {"name": "Existing"})
    assert "error" in response
    assert target.lstat().st_ino == before.st_ino
    assert server._methods["projects.list"](2, {})["result"]["projects"] == []


@pytest.mark.parametrize("root_kind", ["unset", "missing", "relative", "symlink"])
def test_workspace_root_must_be_configured_existing_and_not_symlink(tmp_path, root_kind):
    root = tmp_path / "root"
    if root_kind == "unset":
        configure_root("")
    elif root_kind == "relative":
        configure_root("relative-root")
    elif root_kind == "symlink":
        actual = tmp_path / "actual"
        actual.mkdir()
        root.symlink_to(actual, target_is_directory=True)
        configure_root(root)
    else:
        configure_root(root)
    response = server._methods["projects.create_workspace"](1, {"name": "New"})
    assert "error" in response
    assert not (root / "New").exists()


def test_duplicate_name_is_rejected_case_insensitively(tmp_path):
    root = tmp_path / "root"
    root.mkdir()
    configure_root(root)
    assert "result" in server._methods["projects.create_workspace"](1, {"name": "Alpha"})
    response = server._methods["projects.create_workspace"](2, {"name": "alpha"})
    assert "error" in response
    assert not (root / "alpha").exists()
    assert len(server._methods["projects.list"](3, {})["result"]["projects"]) == 1


def test_registration_failure_removes_only_new_empty_directory(tmp_path, monkeypatch):
    from hermes_cli import projects_db
    root = tmp_path / "root"
    root.mkdir()
    configure_root(root)
    def fail(*args, **kwargs):
        raise RuntimeError("registration failed")
    monkeypatch.setattr(projects_db, "create_project", fail)
    response = server._methods["projects.create_workspace"](1, {"name": "New"})
    assert "error" in response
    assert list(root.iterdir()) == []


def test_registration_failure_preserves_new_user_files(tmp_path, monkeypatch):
    from hermes_cli import projects_db
    root = tmp_path / "root"
    root.mkdir()
    configure_root(root)
    def fail(*args, **kwargs):
        (root / "New" / "keep.txt").write_text("keep")
        raise RuntimeError("registration failed")
    monkeypatch.setattr(projects_db, "create_project", fail)
    assert "error" in server._methods["projects.create_workspace"](1, {"name": "New"})
    assert (root / "New" / "keep.txt").read_text() == "keep"


def test_secondary_profile_uses_its_root_and_registry(tmp_path, monkeypatch):
    launch_root = tmp_path / "launch-workspaces"
    launch_root.mkdir()
    configure_root(launch_root)
    secondary = tmp_path / "secondary"
    secondary.mkdir()
    secondary_root = tmp_path / "secondary-workspaces"
    secondary_root.mkdir()
    atomic_config_write(secondary / "config.yaml", {"webapp": {"project_workspace_root": str(secondary_root)}})
    monkeypatch.setattr(server, "_profile_home", lambda name: secondary if name == "secondary" else None)
    response = server._methods["projects.create_workspace"](1, {"name": "Private", "profile": "secondary"})
    assert "error" not in response, response.get("error")
    assert response["result"]["project"]["primary_path"] == str(secondary_root / "Private")
    assert not (launch_root / "Private").exists()
    assert server._methods["projects.list"](2, {})["result"]["projects"] == []
    assert len(server._methods["projects.list"](3, {"profile": "secondary"})["result"]["projects"]) == 1


def test_concurrent_duplicate_creation_has_one_directory_and_one_project(tmp_path):
    from concurrent.futures import ThreadPoolExecutor
    from hermes_cli import projects_db
    from tui_gateway.project_workspace import create_workspace_project
    root = tmp_path / "root"
    root.mkdir()
    database = tmp_path / "projects.db"
    with projects_db.connect_closing(database):
        pass
    def create(name):
        with projects_db.connect_closing(database) as connection:
            try:
                return create_workspace_project(connection, name, str(root)).id
            except ValueError:
                return None
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(create, ["Alpha", "alpha"]))
    assert sum(result is not None for result in results) == 1
    assert len(list(root.iterdir())) == 1
    with projects_db.connect_closing(database) as connection:
        assert len(projects_db.list_projects(connection)) == 1
