cask "xrift-studio" do
  version "1.1.6"
  sha256 "20f3a3f8cee17904a2be670bd195113e18cde8c279ae1b2d11b929685844ee86"

  url "https://github.com/WebXR-JP/xrift-studio/releases/download/v#{version}/XRift.Studio_#{version}_darwin_universal_release.dmg"
  name "XRift Studio"
  desc "Create worlds and items for XRift"
  homepage "https://webxr-jp.github.io/xrift-studio/"

  auto_updates true
  depends_on :macos

  app "XRift Studio.app"
end
