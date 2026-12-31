#!/bin/sh
# Double-click this once. It builds NS Design.app on this Mac, puts it in your Applications folder and opens it.
cd "$(dirname "$0")"
echo ""
echo "  Setting up NS Design"
echo ""
if sh mac/build.sh --install; then
  echo ""
  echo "  Done. NS Design is in your Applications folder (the one inside your home folder)."
  echo "  Opening it now. You can close this window."
  echo ""
  open "$HOME/Applications/NS Design.app"
else
  echo ""
  echo "  The app window could not be built, so NS Design will open in your browser instead."
  echo "  Leave this window open while you work."
  echo ""
  exec sh "./Start NS Design.command"
fi
