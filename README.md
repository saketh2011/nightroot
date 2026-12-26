# NightRoot

NightRoot is a small pod meant to screw itself into lunar soil, so a payload's battery and electronics stay warmer through the lunar night. We are a high school team building it for the Conrad Challenge.

This repo has two tools:

| Folder | What it does |
|---|---|
| [`dig-simulator`](dig-simulator) | Simulates anything that screws itself into dry sand. Enter your own auger, body and motor. |
| [`heat1d-model`](heat1d-model) | Finds how cold lunar soil gets at our pod's depth, using Paul Hayne's heat1d. |

## Use it in your own project

The dig simulator can be used for burrowing robots, buried sensors, ground anchors or a class project. Download the repo, open `dig-simulator/index.html` and choose **Enter your own digger**. The [simulator README](dig-simulator/README.md) shows how to use it from code.

It has not been checked against real digs yet. If you test it against one, please open an issue with your settings and readings, even if the match is bad.

## License

Our code is under the [MIT License](LICENSE): use it, change it and share it, but keep the copyright notice. heat1d is a separate project with its own license.

## Credits

- Digging physics: Li, Zhang and Goldman, "A Terradynamics of Legged Locomotion on Granular Media," *Science* 339, 2013
- Lunar soil model: [heat1d](https://github.com/phayne/heat1d), Hayne et al., 2017
- Much of the code was written with help from Claude, an AI tool by Anthropic.
