## APP BUILDOUT REQURED

##### Build A NEW Vale App

- ValeVision | Detail Library

    - We already have ValeVision 3D which which contains the  primary render engine and we present our 3d full orangeries, this is the "Max Engine" and is a capable PBR engine built.

    - in there, but now we need a an app that specialises in allowing us to build little detail maquettes so show things like window panel stiles, entablature moulding types and styles, roof constructions etc etc so like ValeVision Gallery but for approved and validated ssot standards

        It will function as a visual gallery and indexing system with a built in 3D Viewer 

- New App Root

    - D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary



##### Indexing

- Each base item in an assembly is a component or a product.
- products and components are assembled into assemblies and assemblies can be bundled to create families.
    - See [Vale Garden Houses - Object Library 2.1](https://adam-noble-01.github.io/ValeCodebase/WebApps/Vale__Presentations/SystemIdea__ObjectLibray/ValeObjectLibrary__Demo__2.0.0__.html#library/LIBRARY)
- We should have a search box similar to ValeVision Gallery



##### 3D Environment View Modes Required

- Viewer mode for employees with all of the tools.
- Streamlines viewer for Clients/Consultants etc
    - Link generation required like with ValeVision
    - Link revocation required like with ValeVision
    - Use same link system UI as ValeVision its attractive and looks nice
- Have a gallery page like ValeVision 3D
- And a viewer like ValeVision 3D
- Do not reinvent the wheel, load the core engine code from ValeVision 3D Max engine and add robust notes explaining we will maintain only one core render engine not two, so we don't have vast amounts of parity to maintain in the future



##### Authoring Environment 

- I will be using SketchUp for authoring components and products that will get built into assemblies
- Image-01 attached shows my Component Editor plugin that allows for the export of items from Sketchup
- We should add full MCP support for this allowing agents to export each part of a model to rebuild the assembly in Vale Detail library.
- The Materials will be in my plugins folder/repo there are SSOT for materials and edge colors etc.
    - C:\Users\adamw\AppData\Roaming\SketchUp\SketchUp 2027\SketchUp\Plugins
    - C:\Users\adamw\AppData\Roaming\SketchUp\SketchUp 2027\SketchUp\Plugins\Na__Common__DataLib__CoreSuEntityStandards



##### Animation System

- The first asset we will build will be a simple window frame arrangement with casements.
    - We need a Side hung variation.
    - We need a top hung variation.
- Will show hinges and allow for clicking on the casement to open and close but also have sliders 
    - Refer to ValeVision 3Ds hover over door prompt that works great.



##### Object Library

- Assemblies are created from the object library, this will be the new full vale object library as detailed on the web link shared elsewhere in this doc.
- Put this at the root of the app and build a sub structure in my style but tailored to that asset hierarchy



##### Standard Project Structure Buildout

- Build subfolders in the established style within 
    - D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary
        - Study ValeVision 3D and ValeLantern Designer, THEIA, AURA, etc
        - All Vale apps follow  a strict naming convention for file naming and folder naming 
        - Copy the same base hierarchy of folders

##### Vale Server Handling

- Load Vale Server Skill 
- Build the standard structure used for Vale Apps on the Vale Server in a new folder mirroring D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary
- Add the folder to NGINX like the others so we can check parity and push code / recieve files made on the survey when needed.



##### Learning & Skills

- I've made a new skills folder.
- Build out the structure like with how i build out my other skills.
- "D:\08__Cloud__Repo__AgentSkills__Private\66-vgh-vale-detail-library"
- Use this folder to explain procedures, coding conventions, tool usage and usage of new MCP Tools built.
    - This becomes the skill for both coding and agentically using the Vale Detail Library as agents will be used extensively to help build and manage models and details in both SketchUp 3D Environment and 3js Environment via the app so a MCP is required to be built like how we did the one for ValeVision 3D and The Lantern Designer App



##### App Styling

- Same Vale Style as the other apps in the ecosystem do not diverge in any way shape or form, use same graphics, app layout, etc.





##### Objective

- Create the ultimate way for Vale Staff to create a robust SSOT for the orangery and conservatory construction details.

- Allow for details to be shared with clients allowing Vale Design Team to discuss common standard details with clients if they request how something is built / functions.

- We will extend more PBR materials with this app to enhance realism, the lantern designer is a good example, but must use with in the realms of using the base MaxEngine and build on top without cloning and having two codebases for a shared graphics engine.

- Wow clients with 3D Demonstrations showing dynamic animations and annotations etc.

    - Create the authoring environment for both humans and Agents to be able to build these experiences from static model elements.

- The viewer environment like the lantern designer showing the same lighting stage and realistic materials etc.

    

##### What This Fixes

- The fact Vale has no SSOT for the construction details.
- Solves their need to build the long term object library proposed in [Vale Garden Houses - Object Library 2.1](https://adam-noble-01.github.io/ValeCodebase/WebApps/Vale__Presentations/SystemIdea__ObjectLibray/ValeObjectLibrary__Demo__2.0.0__.html#library/LIBRARY)
    - Note search my PC for these files as there will be md documents with more info on why the system was required which will help you with the architecture of this app.
- Allows new onboarded people at vale to understand what can be complex assemblies
    - Having a 3D system similar to the lantern designer for employees would be helpful allowing for interactive visual per component and product querying within assemblies.
- Allows for creation of client sharing links which can be revoked if the business required.
- Currently each department at Vale have their own standards library often diverging, this platform allows for consolidation and permanent filing online as the definitive approved gold standard. 
- Vale Admin and managers should be able to add / update details, for now employees view only but have tools to measure and query etc like with the lantern designer 3d space.



## Put together a detailed plan for me here.

D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\InitialPlan__01-Dec-2026__0.0.1__.md