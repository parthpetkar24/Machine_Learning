from pathlib import Path
import yaml

PROJECT_ROOT = Path(__file__).resolve().parents[2]


def load_config(path: str = "ml/config/config.yaml") -> dict:
    config_path = PROJECT_ROOT / path

    with open(config_path, "r") as f:
        cfg = yaml.safe_load(f)

    # Turn every relative path in the YAML into an absolute Path
    cfg["paths"] = {k: PROJECT_ROOT / v for k, v in cfg["paths"].items()}

    return cfg
