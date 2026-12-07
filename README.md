# Bridgeworks

Bridgeworks is a small browser simulator for exploring how loads travel through a planar bridge truss. It uses plain HTML, CSS, and JavaScript, with no build step or package installation. Open `index.html` in a modern browser or serve the project folder with a static web server. The stylesheet requests DM Sans and Manrope from Google Fonts; if those fonts cannot be reached, the page uses system fonts.

## Try it

1. Open the app and choose **Load sample bridge** to load a connected, triangulated truss.
2. Press **Test bridge**. A 100 kN downward load is applied at each of the six deck joints in sequence.
3. Review support reactions and member axial forces in the analysis panel. A run stops if a member exceeds its modeled tensile or compressive capacity.
4. To build a design, choose a steel beam, light beam, or cable, then click two joints. Select **Erase** to remove a specific member; press Escape to exit erase mode. Reset clears the design.
5. After a test completes, select **Download Results** to save a CSV containing the load cases, support reactions, member forces, and capacity status. The file opens in spreadsheet applications such as Excel.

## Model and assumptions

The app assembles and solves a linear-elastic planar truss stiffness matrix for each load position. The left support is pinned (horizontal and vertical restraint); the right support is a roller (vertical restraint). Geometry is scaled to metre units for analysis, and loads and calculated forces are shown in kN. Material stiffness, area, and tensile/compressive limits are simplified teaching values defined in `app.js`; they are not certified structural design values. The model omits bending, buckling, fatigue, and dynamic or impact effects. Cables are represented as linear members with a small compression limit, not as nonlinear tension-only elements.

Before running, the app checks member connectivity, connections at the two supports, support for each deck joint, and whether the stiffness system can be solved at each load position. Detected invalid designs are blocked with a correction hint. These checks are a simplified educational prototype, not engineering design software. See [spec.md](spec.md) for scope and the planned validation review.
