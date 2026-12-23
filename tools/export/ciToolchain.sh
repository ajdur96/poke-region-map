#!/usr/bin/env bash
# CI: the engine's toolchain (its docs/install/linux/UBUNTU.md) and the emulator library, for the jobs in export.yml that build a ROM.
set -e
packages="build-essential binutils-arm-none-eabi gcc-arm-none-eabi libnewlib-arm-none-eabi libpng-dev pkg-config libmgba-dev python3-pil"
download() {
  sudo timeout -k 10 "$1" sh -c "apt-get update -q && apt-get install -y -q --no-install-recommends --download-only $packages"
}
if ! download 3m; then
  echo "::warning::Package download failed or passed its time limit; trying again without the azure mirror"
  sudo sed -i '/azure/d' /etc/apt/apt-mirrors.txt
  download 8m
fi
sudo apt-get install -y -q --no-install-recommends $packages
