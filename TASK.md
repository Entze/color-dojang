# Task

Build color-dojang (色彩道場): a web application with an intuitive and accessible design, hosted on GitHub Pages, where users explore and create beautiful, functional and barrier-free color palettes.

Work unattended. `AGENTS.md` holds the rules of this repository and applies throughout. `minerva/PRIMER.md` describes the harness you develop with. This file describes the task itself. You delete it when the task is done.

## Starting Point

- The local repository has no commits. It contains `TASK.md`, `AGENTS.md` and `minerva/PRIMER.md`.
- The remote repository is <https://github.com/Entze/color-dojang>.
- `gh` is authenticated.
- Other users or agents may create GitHub issues, ADR or USC while you work. `AGENTS.md` says which of them you act on.

## Use Cases

- As a web designer I want to design a beautiful color palette, but I want to ensure that certain pairs of colors have enough contrast and that groups of colors don't overlap too much for people with color vision deficiency (CVD).
- As a web designer I want to select from a set of commonly used widgets and example sites to trial the palette I designed, and I want to view CVD simulations of them.
- As an engineer I want to load an HTML snippet and a CSS sheet so that color-dojang shows the page or widget with its CVD simulations.
- As an artist I want to create a palette one color after another, whereby I can constrain the color space available for the next color by contrast or CVD disjointness.
- As a user I want to export my palette in the coordinate schema of my choice, without having to copy the coordinates of every color.

## Requirements

- Users can select colors via OKLCH, HWB, HSL, HSV or RGB coordinates.
- Contrast between two colors is expressed as a ratio (x:1).
- Users can save palettes and share them.
- A loaded HTML snippet and CSS sheet are shown without running scripts and without loading external resources.

Anything that this file, `AGENTS.md` and `minerva/PRIMER.md` leave open is yours to decide. Record decisions worth keeping as ADR.

## Steps

1. Make the first commit directly on `main`. It contains only `LICENSE.txt` with the AGPL-3.0 license text, and its header is `License under AGPL-3.0-or-later`. This is the only commit on `main` that is not a release or merge commit.
2. Open a pull request titled `Bootstrap repository`. It adds `AGENTS.md`, `minerva/PRIMER.md` and `TASK.md` and sets up the repository's tooling. Run `mise lock` (without arguments) after you install the first tool.
3. Implement the use cases and requirements with the minerva harness.
4. When the task is done, open a pull request that deletes `TASK.md`, then release version `1.0.0`.

## Definition of Done

- Every use case and requirement above is described by one or more active USC whose acceptance criteria are met.
- Every open GitHub issue that reports a bug, and that `AGENTS.md` lets you act on, is fixed.
