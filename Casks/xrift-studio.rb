cask "xrift-studio" do
  version "1.1.0"
  sha256 "6b9b58589c753e19462848da2746f1ca7972c902a7ff748907bd8f012bb36736"

  url "https://github.com/WebXR-JP/xrift-studio/releases/download/v#{version}/XRift.Studio_#{version}_darwin_universal_release.dmg"
  name "XRift Studio"
  desc "Create worlds and items for XRift"
  homepage "https://webxr-jp.github.io/xrift-studio/"

  auto_updates true
  depends_on :macos

  app "XRift Studio.app"
end
