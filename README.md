# Go to Current Song for Cider

A [Cider](https://cider.sh) plugin that adds Apple Music's **Cmd+L**: it opens the album or playlist the current song is playing from and scrolls to the song.

- **Cmd+L** on macOS, **Ctrl+L** on Windows and Linux (there it replaces Cider's own shortcut for Listen Now).
- Also in the main menu under Plugins → Go to Current Song.
- If the song is playing from something else (a station, the Songs list, a search result), its album opens instead.

## Install

With Cider 4.1 running, paste this into your browser's address bar and confirm the prompt in Cider:

```
cider://install-plugin?url=https://github.com/yesnocancel/cider-current-song/archive/refs/heads/main.zip
```

Or open it from a terminal:

- Linux: `xdg-open 'cider://install-plugin?url=https://github.com/yesnocancel/cider-current-song/archive/refs/heads/main.zip'`
- macOS: `open 'cider://install-plugin?url=https://github.com/yesnocancel/cider-current-song/archive/refs/heads/main.zip'`

Then enable **Go to Current Song** in Settings → Extensions → Plugins.

To update, open the same link again.

### Manual install

Copy `plugin.js` and `plugin.yml` into a folder named `yesnocancel.current-song` inside Cider's `plugins` directory, then restart Cider and enable the plugin as above:

- macOS: `~/Library/Application Support/cider/plugins/`
- Linux: `~/.config/cider/plugins/`

## Limits

Tested with library albums and playlists on Cider 4.1.0 for macOS and Linux. Finding the song in the list relies on the markup of Cider's album and playlist pages, so a Cider update can break the scrolling.

## License

MIT
