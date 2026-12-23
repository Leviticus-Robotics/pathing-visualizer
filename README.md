# BioBuzz Pathing Lab

Run the SvelteKit app from this directory.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Use the Field and Robot selectors to add or switch presets. The setup editor updates the preview live. Use Save field or Save robot to persist the active draft. The field owns the robot center’s starting pose and ball positions. The robot preset owns its length, width, drive speed (in/s), turn speed (rad/s), and lateral acceleration (in/s²). The default robot is 16 × 16 in with a drive speed of 50 in/s, a turn speed of 7 rad/s, and a lateral acceleration limit of 40 in/s². The intake is drawn at full width. Intake safety defaults to zero and subtracts the specified inches from each side for planning. Presets are saved in browser storage. Coordinates and robot dimensions are in inches on a 144 × 144 in field. Drag the robot or balls to update their positions, and drag the green ring to change the starting heading. Arrow keys also move a focused object or turn the focused rotation handle. Save moved balls with Save field. Select a proposal to replay it or step between pickups. The default setup is the Five-ball example with Shortest four and Hermite spline selected.

The two TypeScript planners plan through the robot center. The field draws the intake midpoint trace in purple and connects it to the center with dotted lines. Pickup checks use the offset intake during translation. In-place turns keep the robot center fixed. The field art is a backdrop. The planner does not check for obstacles or chassis clearance.

## Pickup order

**Field order** collects all balls in their listed order. **Shortest four** selects four balls, or every available ball if there are fewer than four. Under **Order search**, **Drive + turn** (the default) and **Distance only** rank straight legs through ball centers, including the leg from the robot’s start. **Intake sweep beam** ranks the orders found by sweeping the usable intake width along straight runs. Its width controls how many partial routes survive each layer. Segmentation beam can replay those sweep routes directly, and Hermite spline can plan through their pickup orders. Set **Top K ball orders** next to the pickup-order selector to control how many the motion planner tries. The default is 3. The proposals open on the feasible route with the lowest planner score. Use the pickup-order slider to inspect the other ranked orders and their planned routes. The field leaves balls unlabeled and grays out unselected balls.

## Segmentation beam

Choose **Segmentation beam** and set **K** to control how many arrival poses survive at each pickup count. Add or remove balls in the field editor. The numbered order is the required pickup order.

From each retained pose, the planner incrementally extends a straight run through consecutive balls. It tries zero turn and feasible headings where a ball in the run touches an intake tip. Arrival scores add the actual time so far to the fastest one-ball straight-approach time from the arrival pose. The final layer is ranked by actual time alone.

Incremental angular intersections and batched linear-time top-K selection give O(Kn²) time and O(Kn) space. The beam cap and restricted headings make this an approximation to the continuous problem.

## Hermite spline

Choose **Hermite spline** to open the Spline tab. The planner uses 20 evenly spaced headings by default and tries both intake edges at each heading. It searches for the lowest-scoring route over those poses using lower bounds for untested splines. It solves the intake contacts and measures the path cost only when an optimistic route could still win. Straight departures from the start and straight finishes can use the full planning width. The editor controls the heading count, departure and arrival handle lengths relative to the chord, and whether to try nearby lengths. Toggle **Show control points** to inspect the Bézier handles on the field. **Stop** cancels the worker.

The planner tries straight continuations and both edge pickups. It solves for contacts with the offset intake along each cubic and checks the order within the block. Spline joins share a tangent along the center path. The planner scores each cubic by its arc length divided by drive speed plus λ times the integral of squared curvature over distance. Set λ in the Robot editor. It defaults to 1. Set it to 0 to rank routes by distance. The estimated travel time used by replay still accounts for turning and the lateral acceleration limit. Curvature delay in the proposal is time added beyond the drive–turn estimate. The default lateral acceleration is 40 in/s² and can be edited in the robot preset. The fixed heading grid and sampled handle lengths approximate the continuous choices.

## GitHub Pages

Pushes to `main` build and publish the static site through GitHub Actions. The workflow uses the Pages base path when building. To preview the same path locally, run `BASE_PATH=/pathing-visualizer pnpm build` and then `BASE_PATH=/pathing-visualizer pnpm preview`.
