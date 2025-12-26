Project Description:
This project is a Cesium-based globe specifically engineered to operate in a fully offline environment. It is designed for high-performance visualization of satellite imagery and terrain data.

Key Features:
Fully Offline Capability: Operates without any external internet connection, making it suitable for secure or isolated environments.

Satellite Imagery: Fetches high-resolution satellite tiles via WMS (Web Map Service) through GeoServer.

3D Terrain Visualization: Retrieves DEM (Digital Elevation Model) data in RGB format from GeoServer and converts it into a seamless 3D terrain structure within the Cesium environment.

Technical Workflow:
Data Source: GeoServer acts as the primary map server.

Imagery: Standard satellite layers are served as WMS layers.

Terrain: RGB-encoded DEM data is processed and rendered to provide realistic 3D topography and elevation.
