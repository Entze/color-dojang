# color-dojang (色彩道場)

Explore and create beautiful, functional and barrier-free color palettes in your browser.

<a href="https://0rwx.com/">
  <picture>
    <source srcset=".github/images/AI-X-dark.svg" media="(prefers-color-scheme: dark)">
    <img src=".github/images/AI-X-light.svg" alt="AI:X, the 0rwx label EXECUTE" height="64">
  </picture>
</a>

## Usage

Open <https://entze.github.io/color-dojang/>. You can compose a palette from named colors and select each color by its OKLCH, HWB, HSL, HSV or RGB coordinates or in CSS notation. color-dojang shows the contrast between the colors and checks the minimum contrast that you require for pairs of them. It also shows which colors of a group look too similar to people with protan, deutan or tritan color vision deficiency (CVD).

Trial your palette on example widgets and sites. color-dojang assigns the colors to roles such as background, text and accent by their names, and you can change that. Simulations show the examples as people with CVD see them.

Export the palette as CSS custom properties, SCSS variables or JSON, with coordinates in any of the schemas above.

To build a palette one color after another, constrain the next color by its contrast to the others and by how well people with CVD can tell them apart. The color space then shows which colors are available.

Saved palettes stay in your browser. They are not sent to a server. To share a palette, copy its link: it contains the whole palette.

You can also load your own HTML snippet and CSS sheet. They are shown without running scripts and without loading anything from other servers, and the sheet can use the colors of the palette as custom properties such as `var(--accent)`.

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
