🎄 **Genève Noël 360: How I built it with LUX and Claude Code**

Following several requests, I thought I would share my approach, the technologies I used and a consolidated version of my main prompts.

The most important learning from this experiment is that you don't need to ask AI to build everything from scratch. Instead, ask it to identify the best existing technologies for the experience you want to create, and then combine them with ServiceNow's native capabilities.

**1️⃣ THE VISUALISATION TECHNOLOGY**

The secret behind the Geneva visualisation was to import Geneva rather than build Geneva!

Instead of manually drawing the city using SVG, I used:

- **MapLibre GL JS:** An interactive geographical rendering engine supporting camera positioning, rotation, pitch and 3D building extrusions.
- **OpenFreeMap / OpenMapTiles:** Real geographical data, including streets, buildings, water and city geometry.
- **Custom visual layers:** Christmas lighting, operational markers, animated landmarks, fountain effects and projection experiences.
- **ServiceNow LUX:** The application experience, operational controls, ServiceNow data, workflows, AI and integrations.

MapLibre and OpenFreeMap gave me a geographical foundation on which I could progressively build the experience. I didn't need to manually model the streets or buildings of Geneva.

The same principle can be applied to many other use cases.

**2️⃣ MY DEVELOPMENT METHODOLOGY**

I didn't try to describe the entire application in one giant prompt. Instead, I acted as the architect, product owner and creative director, while Claude Code acted as the developer.

My approach was:

- **Define the vision:** What experience do I want the audience to have?
- **Challenge the architecture:** Ask Claude to evaluate existing technologies instead of reinventing everything.
- **Build the visual foundation:** Get the geography, buildings and camera right before introducing complexity.
- **Establish the visual identity:** Iterate on screenshots, colours, lighting and atmosphere.
- **Connect the business capabilities:** Introduce native ServiceNow records, workflows, AI and integrations.
- **Create memorable moments:** CCTV restoration, physical IoT integration, projections and animations.
- **Engineer the demonstration:** Cinematic introduction, scenario reset, timing and recording.

One of the most important aspects was **screenshot-driven development**.

I regularly shared screenshots with Claude, explaining what I liked, what I didn't like and what I wanted to improve.

Rather than simply saying "make it look better", I provided specific artistic direction: darker buildings, warmer Christmas lights, more realistic camera movements, smaller markers, less visual clutter, etc.

I also regularly challenged Claude's proposed technical approaches before allowing it to implement them.

**3️⃣ MY MAIN PROMPTS**

Below are seven consolidated versions of my prompts. The actual development involved many more iterations, but these capture the main principles and should give you a good starting point for your own experiments.

━━━━━━━━━━━━━━━━━━━━

**PROMPT 1: Define the vision and architecture**

PROMPT-ID: 20261209-0916-GN01

I want to build an immersive Christmas Operations Center using ServiceNow LUX.

Imagine being responsible for managing Christmas decorations across the entire city of Geneva, Switzerland.

The application should provide an interactive geographical experience, allowing operators to monitor Christmas installations, identify faults, manage incidents, optimise energy consumption and orchestrate lighting experiences.

I don't want a traditional enterprise dashboard with a map embedded in the middle. I want the map itself to be the primary operational experience.

The visual quality should be comparable to a modern city simulation or mission control centre.

Before writing any code:

- Evaluate suitable rendering technologies and existing geographical data sources.
- Determine how we can reuse real city geometry rather than manually creating Geneva.
- Assess compatibility with the LUX application architecture.
- Consider performance, maintainability and integration with native ServiceNow capabilities.
- Recommend an architecture and explain its limitations.

Do not implement anything until the architecture has been agreed.

Begin your report with RESULT-FOR: 20261209-0916-GN01 and preserve this identifier in associated documents and reviews.

━━━━━━━━━━━━━━━━━━━━

**PROMPT 2: Build the geographical foundation**

PROMPT-ID: 20261209-0916-GN02

Build the geographical foundation of the application using MapLibre GL JS and OpenFreeMap vector tiles.

The principle is to import Geneva, not build Geneva.

Requirements:

- Use real geographical coordinates and existing building geometry.
- Render buildings using 3D extrusions where building data is available.
- Provide interactive zoom, pan, rotation and camera tilt.
- Use a dark nighttime map style with deep blue water and visible building geometry.
- Centre the initial experience around Geneva's lakefront, including the Jet d'Eau and the surrounding city.
- Support custom visual layers and geographically positioned operational markers.
- Preserve the ability to add animated landmarks, lighting effects and projections.
- Make the map occupy most of the available application viewport.

Do not build a manually drawn SVG representation of the city or attempt to model every building independently.

Focus exclusively on establishing a beautiful, performant and reusable geographical foundation.

Verify the application renders correctly within LUX before proceeding with more complex functionality.

Begin your report with RESULT-FOR: 20261209-0916-GN02 and preserve this identifier in associated documents and reviews.

━━━━━━━━━━━━━━━━━━━━

**PROMPT 3: Establish the artistic direction**

PROMPT-ID: 20261209-0916-GN03

The geographical foundation is now in place. I want to transform it into a visually spectacular Christmas Operations Center.

The experience should feel like Geneva at blue hour, combining realistic city geometry with a premium festive atmosphere.

Visual direction:

- Deep midnight blue and navy colours.
- Warm golden Christmas lights along streets and waterfronts.
- Subtle glowing effects around Christmas installations.
- Illuminated Christmas trees at selected locations.
- A recognisable, animated Jet d'Eau with controllable lighting.
- Operational markers with clear status colours and subtle glow effects.
- Refined typography and compact operational controls.
- Strong contrast between the dark city and illuminated Christmas decorations.

Avoid excessive neon, oversized markers, generic dashboard cards and cartoon-like decorations.

The city must remain the dominant visual element.

Reuse the existing geographical rendering engine and implement additional visual effects through suitable custom layers or overlays.

Prioritise visual coherence, geographical accuracy and rendering performance.

Begin your report with RESULT-FOR: 20261209-0916-GN03 and preserve this identifier in associated documents and reviews.

━━━━━━━━━━━━━━━━━━━━

**PROMPT 4: Connect the experience to ServiceNow**

PROMPT-ID: 20261209-0916-GN04

Now connect the immersive city experience to native ServiceNow capabilities.

Model a simulated Christmas operation consisting of approximately 1,370 IoT devices across 48 installations.

The application should support:

- Christmas installation and device inventory.
- Operational, degraded, offline and standby statuses.
- Active faults and incidents.
- Maintenance teams and restoration activities.
- Energy consumption and sustainability targets.
- Scheduled Christmas lighting and projection experiences.

Use native ServiceNow records and capabilities wherever appropriate, including CMDB, incidents, tasks and workflows.

Each map marker should correspond to an operational installation with relevant underlying data.

Allow operators to inspect an installation, identify affected devices, create an incident directly from the map and monitor restoration progress.

Introduce simulated CCTV feeds at selected locations to make the operational experience visually tangible.

Clearly separate simulated city infrastructure from real external integrations.

Preserve the existing visual quality and avoid turning the application into a conventional form-based interface.

Begin your report with RESULT-FOR: 20261209-0916-GN04 and preserve this identifier in associated documents and reviews.

━━━━━━━━━━━━━━━━━━━━

**PROMPT 5: Make AI actionable and connect the physical world**

PROMPT-ID: 20261209-0916-GN05

Extend the Christmas Operations Center with actionable AI capabilities and real-world IoT integration.

For sustainability:

- Display current and forecast energy consumption against an operational target.
- Introduce a scenario where forecast consumption exceeds the target.
- Allow AI to analyse the situation and recommend an optimisation plan.
- Explain the expected impact of each recommendation.
- Allow the operator to review and apply the plan.
- Update the projected energy consumption to reflect the applied actions.

For IoT:

- Provide lighting controls for the Jet d'Eau.
- Allow the operator to change the simulated fountain's lighting colour.
- Integrate with a real external lighting device using ServiceNow integration capabilities.
- Synchronise the physical device with the selected colour.
- Clearly distinguish simulation from live device control.
- Include safeguards to prevent unintended physical commands.

AI should not simply provide a textual response. It should support decisions that can be translated into concrete operational actions.

Begin your report with RESULT-FOR: 20261209-0916-GN05 and preserve this identifier in associated documents and reviews.

━━━━━━━━━━━━━━━━━━━━

**PROMPT 6: Introduce cinematic storytelling**

PROMPT-ID: 20261209-0916-GN06

I want the application to open with a cinematic introduction to Geneva.

Create a smooth camera sequence of approximately 14 seconds using the existing map rendering engine.

The sequence should:

- Begin with a high, top-down view over Lake Geneva.
- Gradually tilt towards the city.
- Reveal the illuminated Jet d'Eau.
- Travel towards the decorated streets around Rue du Rhône.
- Continue towards the University of Geneva at Bastions.
- Rise smoothly into the final operational overview.

Use continuous camera motion with natural acceleration and deceleration.

Avoid abrupt camera cuts, unnecessary rotations or movements that make the viewer lose their geographical orientation.

The result should feel like the opening of a premium city simulation, not a standard map zoom animation.

Allow the introduction to be replayed and cancelled by user interaction.

Preserve all existing operational functionality.

Begin your report with RESULT-FOR: 20261209-0916-GN06 and preserve this identifier in associated documents and reviews.

━━━━━━━━━━━━━━━━━━━━

**PROMPT 7: Refine using screenshots**

PROMPT-ID: 20261209-0916-GN07

Act as a senior UI/UX designer specialising in immersive operational applications.

Review the attached screenshot of the current application.

Evaluate:

- Visual hierarchy.
- Colour consistency.
- Typography.
- Lighting and atmosphere.
- Density of information.
- Realism and geographical context.
- Quality of operational markers.
- Unnecessary visual clutter.
- Overall professional appearance.

Identify the five improvements that would have the greatest visual impact.

Preserve the existing functionality, data model and architectural foundation.

Implement focused visual improvements rather than redesigning the entire application.

Do not introduce unrelated functionality.

After implementation, validate the rendering in a browser and report what was actually verified.

Begin your report with RESULT-FOR: 20261209-0916-GN07 and preserve this identifier in associated documents and reviews.

━━━━━━━━━━━━━━━━━━━━

**4️⃣ WHAT ACTUALLY HAPPENED DURING DEVELOPMENT**

The original development was considerably more iterative than these seven prompts suggest.

My main milestones were:

- P00: Environment readiness and application isolation.
- P01: Photographic visualisation approach, which I subsequently rejected.
- P02: MapLibre and OpenFreeMap feasibility.
- P03: Real geographical foundation.
- P04: Markers, Christmas atmosphere and visual refinement.
- P05: Festive control centre and Jet d'Eau.
- Intermediate iterations: ServiceNow data, operational scenarios, AI, CCTV and IoT.
- P13: Incident viewer, dispatch, sustainability and projection workflows.
- P14: CCTV restoration effects and show experiences.
- P15: Cinematic camera introduction.
- P16: Blue-hour palette and Christmas visual refinement.
- P17–P19.1: Clock, countdown, projections and final UI refinements.
- P20: Recording preparation, deterministic scenario reset and countdown.

My initial approach was not the one I ultimately used. I challenged it, changed direction and then built progressively on a better technical foundation.

I also used build checkpoints, snapshots and rollback mechanisms throughout development.

**5️⃣ HOW TO APPLY THIS TO OTHER LUX APPLICATIONS**

This methodology isn't specific to Christmas, Geneva or even geographical maps.

Depending on the experience you want to create, there are many specialised libraries worth exploring:

- City operations centre: MapLibre GL JS, OpenFreeMap.
- Building or campus management: SVG, Three.js, floor plan libraries.
- Industrial digital twins: Three.js, Babylon.js.
- Network topology: Cytoscape.js.
- Complex relationship visualisation: D3.js.
- Workflow visualisation: React Flow.
- Advanced analytical dashboards: Apache ECharts.
- Interactive process simulations: Canvas, WebGL.

These are technologies to explore, not a list of libraries I have personally validated with LUX. Ask Claude to assess their compatibility before starting implementation.

**6️⃣ MY BIGGEST TAKEAWAYS**

💡 Don't start by asking AI to build a dashboard. Start by describing the experience you want to create.

💡 Don't reinvent existing technologies. Ask AI to identify the best libraries for your specific use case.

💡 Separate the visualisation engine from the ServiceNow business logic.

💡 Use screenshots and specific artistic direction to progressively improve the experience.

💡 Build incrementally. Establish the visual foundation before adding advanced functionality.

💡 Challenge AI's recommendations. AI-assisted development doesn't eliminate the need for architectural judgement.

💡 Think about storytelling from the beginning. What will make someone remember your demonstration?

The real cheat code isn't a particular prompt. It's combining the right existing technologies with ServiceNow's native capabilities, using AI to accelerate the development and continuously refining the experience.

I'm still exploring what's possible with LUX, but I hope this helps you push your own experiments a little further! 😁

🎬 Genève Noël 360:
https://youtu.be/YXL7YTfbdM0

🏎️ Previous Formula 1 Race Control Center:
https://youtu.be/oUViaGRKXtQ

🎅 Merry Christmas everyone!
