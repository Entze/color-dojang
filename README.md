# color-dojang (色彩道場)

Explore and create beautiful, functional and barrier-free color palettes in your browser.

color-dojang shows you the contrast between the colors of a palette and how people with color vision deficiency (CVD) see them.

## Usage

Open <https://entze.github.io/color-dojang/>. You can select colors by their OKLCH, HWB, HSL, HSV or RGB coordinates or in CSS notation.

## Development

You need [mise](https://mise.jdx.dev/). It installs every other tool.

```sh
git clone https://github.com/Entze/color-dojang.git
cd color-dojang
mise install
mise run setup
```

List the development tasks with `mise tasks`. The most common ones are:

```sh
mise run dev    # serve the application
mise run check  # run the fast checks
mise run fix    # fix what can be fixed automatically
mise run test   # run the unit tests
mise run e2e    # test the built application in a browser
```

## Support

Report bugs and request features in the [GitHub issues](https://github.com/Entze/color-dojang/issues).

## Contributing

Read [AGENTS.md](AGENTS.md) for the rules of this repository and [minerva/PRIMER.md](minerva/PRIMER.md) for the development harness. Notable changes are listed in [CHANGELOG.md](CHANGELOG.md).

## License

[AGPL-3.0-or-later](LICENSE.txt)
