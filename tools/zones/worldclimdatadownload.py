from pathlib import Path
import urllib.request
import zipfile

BASE_URL = "https://geodata.ucdavis.edu/climate/worldclim/2_1/base"
ARCHIVES = [
    "wc2.1_2.5m_bio.zip",
    "wc2.1_2.5m_elev.zip",
]


def download_and_extract(output_dir: str = "data/worldclim_2.5m") -> None:
    out_path = Path(output_dir)
    out_path.mkdir(parents=True, exist_ok=True)

    for archive_name in ARCHIVES:
        url = f"{BASE_URL}/{archive_name}"
        zip_path = out_path / archive_name
        extract_dir = out_path / archive_name.removesuffix(".zip")

        if not zip_path.exists():
            print(f"Downloading {url}...")
            urllib.request.urlretrieve(url, zip_path)
        else:
            print(f"Using cached {zip_path}")

        if not extract_dir.exists():
            print(f"Extracting {zip_path} -> {extract_dir}...")
            with zipfile.ZipFile(zip_path, "r") as zf:
                zf.extractall(extract_dir)
        else:
            print(f"Already extracted at {extract_dir}")


if __name__ == "__main__":
    download_and_extract()