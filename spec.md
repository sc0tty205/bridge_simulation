# Bridge Simulation Spec

## Purpose
Educate students about how loads are transferred through a bridge, including the distinction between support reaction forces and forces in bridge members.

## Users
Students.

## Platform and presentation
A web app simulator. The main screen shows a bright blue sky, a gap between two pieces of ground, a member palette on the left, and a play button in the top-right corner. Keep the bridge workspace usable on smaller screens and make controls and force results accessible by keyboard and screen readers.

## Construction
Students drag members from the palette into the workspace. Members snap to defined connection points and lock in place. The two ground edges mark the bridge span and support locations. The initial version uses a 2D, pin-jointed truss: members connect only at joints, and joints do not transfer bending moments. Each member type has fixed, displayed material and cross-section properties and tensile and compressive strength limits.

The simulator must identify invalid designs before running, including disconnected members, unsupported joints, and structurally unstable layouts. Explain the issue and how to correct it; do not report an invalid design as a structural failure.

## Physics and calculations
Use a linear-elastic, quasi-static planar truss model. Treat the car as a known downward point load applied at each deck joint in sequence as it crosses the span; do not model acceleration, impact, or other dynamic effects. Use the fixed member properties to calculate forces.

Display and label separately:
- Support reaction forces at the bridge supports.
- Axial force in each member, marked as tension or compression.

Show units for loads and calculated forces. The model does not simulate bending, fatigue, or buckling; member strength checks use the specified tensile and compressive limits only.

## Run, results, and failure criteria
The play button starts the car crossing and evaluates the bridge at each load position. Only one car may run at a time. Disable or otherwise prevent starting another run while one is in progress.

The bridge fails if any member's calculated tensile or compressive force exceeds its corresponding strength limit at any load position. When it fails, stop the run, identify the car position and affected member(s), and show the force, applicable limit, and whether it is in tension or compression. If every load position is within limits, show a success message after the car reaches the other side.

Students can reset the simulation and edit their bridge after a run. Provide clear feedback if a run cannot start because the design is invalid.

## Out of scope
- Multiple cars running at the same time.
- Dynamic effects such as acceleration, impact, and vibration.
- Bending, fatigue, and buckling failure analysis.

## Team Workflow
- Brennan: Add design features to polish the app
- Malachi: Validation and testing
- Talon: Finalize the spec and documentation then turn it in
