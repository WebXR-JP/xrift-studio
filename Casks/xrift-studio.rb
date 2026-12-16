cask "xrift-studio" do
  version "1.1.2"
  sha256 "1145f3bf4220d7a4bfb315328a96c618510ebc561b60a698bb0b94f4c53732ab"

  url "https://github.com/WebXR-JP/xrift-studio/releases/download/v#{version}/XRift.Studio_#{version}_darwin_universal_release.dmg"
  name "XRift Studio"
  desc "Create worlds and items for XRift"
  homepage "https://webxr-jp.github.io/xrift-studio/"

  auto_updates true
  depends_on :macos

  app "XRift Studio.app"
end
