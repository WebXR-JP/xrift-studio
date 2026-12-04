cask "xrift-studio" do
  version "1.0.22"
  sha256 "a7cf2edd46eef7601ba4c898c5e431871948359a3baf5a315c915349af470682"

  url "https://github.com/WebXR-JP/xrift-studio/releases/download/v#{version}/XRift.Studio_#{version}_darwin_universal_release.dmg"
  name "XRift Studio"
  desc "Create worlds and items for XRift"
  homepage "https://webxr-jp.github.io/xrift-studio/"

  auto_updates true
  depends_on :macos

  app "XRift Studio.app"
end
