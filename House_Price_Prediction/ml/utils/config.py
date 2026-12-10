from pathlib import Path
import yaml

PROJECT_ROOT=Path(__file__).resolve().parents[2]

def load_config(path: str = "ml/config/config.yaml") -> dict:
    config_path = PROJECT_ROOT / path

    print("Loading config from:", config_path)

    with open(config_path, "r") as f:
        cfg = yaml.safe_load(f)

    print("Loaded config:", cfg)
    print("Paths type:", type(cfg["paths"]))

    cfg["paths"] = {
        k: PROJECT_ROOT / v
        for k, v in cfg["paths"].items()
    }

    return cfg
