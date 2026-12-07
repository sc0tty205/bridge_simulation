# Bridgeworks Simulator Specification

## Purpose

Bridgeworks helps students explore how loads travel through a bridge and how support reactions differ from forces inside bridge members.

## Users and platform

The intended users are students. The product is a browser-based simulator with a bridge-building workspace, member palette, analysis panel, and controls to test and reset a design. The layout adapts to smaller screens. The interface includes keyboard-operable joints and members; accessibility and responsive behavior still require manual review as described below.

## Bridge construction

The workspace contains six deck joints and six lower-chord joints. Students select a steel beam, light beam, or cable from the palette, then select two joints to place a member between them. Selecting the same joint twice cancels the pending placement. Duplicate members between the same two joints are prevented. The Erase control enters a mode for removing a specific member by clicking or focusing it and pressing Enter, Delete, or Backspace; Escape exits erase mode. The sample bridge control loads a triangulated example.

The model is a two-dimensional, pin-jointed truss. Members meet only at joints, which do not transfer bending moments. The left support restrains horizontal and vertical movement; the right support restrains vertical movement. Members use fixed teaching values for elastic modulus, area, and tensile and compressive limits. Those values are defined in `app.js` and are not displayed in the current interface.

## Analysis model

The simulator uses a linear-elastic, quasi-static planar truss stiffness model. A 100 kN downward point load is applied to each of the six deck joints in sequence. The solver reports support reactions and axial force in each member for the current load position, and displays the case with the greatest member-force magnitude after a successful run. Positive member force is tension; negative member force is compression. Forces are displayed in kN. After a test completes, Download Results exports the recorded load cases, reactions, member forces, and capacity status to CSV.

The model does not include dynamic or impact effects, bending, fatigue, or buckling. Cables are modeled as linear members with a small compression capacity, not as nonlinear tension-only elements. Material values and capacities are simplified teaching examples, not certified structural design values.

## Validation and run behavior

Before a run, the app checks that members form one connected structure, both support joints are connected, every deck joint has at least one connected member, and the stiffness system can be solved for each deck load position. It blocks runs for detected invalid designs and displays a corrective hint. This is a simplified set of checks; it does not separately inspect every possible unsupported non-deck joint.

Only one run can proceed at a time. The Test bridge button is disabled while the car advances through the six deck joints. A run stops when a member's tensile or compressive limit is exceeded, or if the solver encounters instability. The failure toast identifies the load position, member type, force type, and calculated force. The current interface does not identify a unique member when multiple members share a type, and does not display the applicable strength limit in its failure message. A run within all modeled limits ends with a success message. Students can reset and edit the design after a run.

## Review and validation plan

The following checks are planned. They are not recorded as passed by this document; add results after the validation pass.

- Build a valid bridge and verify member placement at joints, duplicate prevention, erase mode and Escape exit, sample loading, and editing after a completed run.
- Try disconnected member groups, missing support connections, unsupported deck joints, and unstable layouts. Confirm each detected invalid design is blocked with a useful correction hint and is not labeled a strength failure.
- For a stable design, inspect all six load positions and confirm support reactions and member axial forces are distinct, use kN, and identify tension or compression. Confirm the results CSV contains all six cases and their member forces.
- Exercise tensile and compressive limit failures. Confirm the run stops at the failing load position and compare the toast and result panel with the calculated force, member identity, force type, and applicable limit requirements above.
- Exercise a design that stays within all modeled limits and confirm the car reaches the final deck joint and success feedback appears.
- Attempt to start another run while one is in progress and confirm a second run cannot start.
- Review the layout at small viewport widths and use keyboard and screen-reader navigation to inspect controls, joints, members, status messages, validation feedback, and results.

## Out of scope

- Multiple simultaneous cars.
- Acceleration, impact, vibration, or other dynamic effects.
- Bending, fatigue, or buckling analysis.
- Certified engineering design or safety decisions.

## Team workflow

- Brennan: Add design features to polish the app.
- Malachi: Perform validation and testing; record results and issues.
- Talon: Finalize the specification and documentation, then submit the project.
