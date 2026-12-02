# Bridgeworks

A small, dependency-free browser simulator for exploring how loads travel through a planar bridge truss. Open `index.html` directly in a modern browser, or serve this folder with any static web server; no build step or package install is required.

## Try it

1. Open the app and choose **Load sample bridge** to see a connected, triangulated truss.
2. Press **Test bridge**. The car applies a quasi-static 100 kN downward point load at each of the six deck joints in sequence.
3. Watch the separate support reactions and member axial forces. A run stops if a member exceeds its modeled tensile or compressive capacity.
4. Press reset to clear the bridge. To design your own, choose a steel beam, light beam, or cable, then click two joints to place it. Click a placed member to remove it; use the undo arrow to remove the last member.

## Model and assumptions

The app assembles and solves the linear-elastic planar truss stiffness matrix for each load position. The left support is pinned (horizontal and vertical restraint); the right support is a roller (vertical restraint). Geometry uses metre-scale coordinates and forces are shown in kN. Material stiffness, area, and tensile/compressive limits are example teaching values in `app.js`, not certified structural design values. The model omits bending, buckling, fatigue, and dynamic or impact effects. Cables are represented by a simple linear member with a small compression limit; this is not a nonlinear tension-only cable model.

The stability check detects disconnected deck joints and singular stiffness matrices, and gives a correction hint. This is an educational prototype, not engineering design software.
