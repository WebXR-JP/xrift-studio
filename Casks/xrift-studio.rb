cask "xrift-studio" do
  version "1.0.21"
  sha256 "0dcbef1c26114f0066f3ed6f06c6823f93bb2d074e4de5fe0dd770ad32ceb764"

  url "https://github.com/WebXR-JP/xrift-studio/releases/download/v#{version}/XRift.Studio_#{version}_darwin_universal_release.dmg"
  name "XRift Studio"
  desc "Create worlds and items for XRift"
  homepage "https://webxr-jp.github.io/xrift-studio/"

  auto_updates true
  depends_on :macos

  app "XRift Studio.app"
end
