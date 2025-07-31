# GLXH Cesium 飞行模拟开发文档

## 1. 项目概述

GLXH Cesium 是一个基于 Web 的高精度飞行模拟和噪音可视化平台。它利用 Cesium.js 强大的三维地球渲染能力，结合 React、Redux 和 Ant Design，为用户提供了一个交互式的飞行环境。

主要功能包括：
- **三维地球可视化**: 基于 Cesium 实现全球地形和建筑的三维展示。
- **飞行模拟**: 支持导入、创建和模拟多个航班的飞行轨迹。
- **实时噪音可视化**: 根据飞机的飞行状态（高度、速度、阶段）实时计算并以高性能离散点图元的形式渲染飞机周围的噪音分布。
- **航线管理**: 支持加载预设航线和创建、编辑、保存自定义航线。
- **交互式控制**: 提供飞行控制面板，可调整模拟速度、暂停/播放、重置、跟踪特定航班以及切换不同可视化效果（如航迹墙、噪音）。
- **相机控制**: 提供灵活的相机操作，包括自由漫游、定位到机场、锁定跟踪航班等。

该项目旨在为航空研究、飞行训练、环境评估等领域提供一个功能强大、可扩展的可视化分析工具。

## 2. 技术栈

- **前端框架**: [React](https://react.dev/)
- **UI 组件库**: [Ant Design](https://ant.design/)
- **三维地球引擎**: [Cesium.js](https://cesium.com/)
- **React-Cesium 封装**: [Resium](https://resium.reearth.io/)
- **状态管理**: [Redux Toolkit](https://redux-toolkit.js.org/)
- **打包与构建**: [Vite](https://vitejs.dev/)
- **数据解析**: [PapaParse](https://www.papaparse.com/) (用于解析 CSV 航线文件)

## 3. 项目结构

```
glxhcesium/
├── public/                # 静态资源目录
│   └── data/              # 存放航线、模型、机场等数据
├── src/
│   ├── Components/        # React 组件
│   │   ├── CesiumMap/     # 地图核心组件及相关图层
│   │   ├── NavBar/        # 左侧导航栏相关组件
│   │   ├── SideBar/       # 左侧功能面板容器
│   │   └── ...
│   ├── store/             # Redux 状态管理
│   │   ├── airportsSlice.js
│   │   ├── cameraMovingSlice.js
│   │   ├── cesiumSlice.js
│   │   ├── flightSlice.js
│   │   └── ...
│   ├── util/              # 工具函数、算法和管理器
│   │   ├── NoiseCalculation.js # 噪音计算
│   │   ├── RouteCompute.js     # 航线轨迹点和姿态计算
│   │   └── ...
│   ├── App.jsx            # 应用主入口组件
│   ├── index.jsx          # React 应用根文件
│   └── vite.config.mjs    # Vite 配置文件
├── DEV_DOC.md             # 开发文档
└── package.json           # 项目依赖与脚本
```

### 3.1. `public/data` 数据目录

- `airports/`: 存放各个机场的航线数据。每个机场一个子目录（如 `HKG`），其中包含 `manifest.json`（航线列表）和 `route/` 子目录（存放具体航线 `.csv` 文件）。
- `flight/`: 存放航班计划。`manifest.json` 列出了所有可用的航班文件，每个航班是一个独立的 `.json` 文件。
- `model/`: 存放 3D 模型，如飞机模型 `Cesium_Air.glb`。
- `AirportLocation.csv`: 全局机场位置信息文件。

### 3.2. `src/Components` 组件目录

- **`CesiumMap/`**: 包含所有与 Cesium 地图直接交互的组件。
  - `CesiumMap.jsx`: 核心地图组件，初始化 `Viewer` 并集成所有地图图层和功能。
  - `Flights.jsx`: 负责渲染所有飞机实体及其航迹线。
  - `NoisePointsPrimitive.jsx`: **高性能噪音可视化核心组件**。它使用 `PointPrimitiveCollection` 一次性创建大量点，并通过 `modelMatrix` 整体平移和节流更新颜色，以实现高效的动态噪音渲染。
  - `Route.jsx`: 渲染显示的航线路径。
  - `FlownWall.jsx`: 渲染已飞过的航迹墙效果。
  - `InstrumentPanel.jsx`: 显示被跟踪飞机的仪表盘信息（速度、高度、姿态等）。
- **`NavBar/` & `SideBar/`**: 构成应用的左侧交互区域。
  - `NavBar.jsx`: 可展开的垂直导航栏，用于切换不同的功能面板。
  - `SideBar.jsx`: `NavBar` 切换后，在此处渲染具体的功能面板，如 `Control.jsx`, `Search.jsx` 等。
  - `Control.jsx`: 飞行控制面板，提供开始/暂停、速度控制、视角锁定等功能。
  - `FlightController.jsx`: 航班管理面板，用于导入或创建航班。
  - `RouteManagement.jsx`: 航线管理面板，用于显示、预览、创建自定义航线。

## 4. 状态管理 (Redux)

项目使用 Redux Toolkit 进行集中的状态管理，分为几个 slice：

- **`flightSlice.js`**: 管理与飞行和航线相关的核心状态。
  - `flights`: 已导入的航班列表。
  - `routes`: 已加载的航线数据（点集）。
  - `flightStart`: 模拟是否正在运行。
  - `flightSpeed`: 模拟速度。
  - `noiseVisible`, `wallVisible`: 噪音和航迹墙的可见性。
  - `activeMode`: 左侧边栏当前激活的功能模式。
  - ...
- **`cameraMovingSlice.js`**: 管理相机行为。
  - `target`: 相机 `flyTo` 的目标坐标。
  - `trackedFlightName`: 正在被跟踪的航班名称。
  - `viewLocked`: 是否启用尾随视角锁定。
- **`cesiumSlice.js`**: 管理与 Cesium 实例自身相关的状态。
  - `viewerReady`: Cesium `Viewer` 是否已初始化完成。
  - `flightStartTime`: 模拟的起始 `JulianDate`。
- **`airportsSlice.js`**: 异步加载和存储机场列表数据。
- **`performanceSlice.js`**: 管理性能相关的配置，如阴影、雾效等。

## 5. 核心工具与算法

`src/util` 目录下存放了项目的主要业务逻辑和算法实现。

- **`RouteCompute.js`**: 航线计算核心。
  - `buildRouteSamples`: 将离散的航路点（`.csv`）转换为平滑的 `SampledPositionProperty`。它能智能处理直线和圆弧转弯，确保飞机在转弯时姿态平滑自然。
  - `makeVelocityWithBank`: 基于飞机的速度方向（`VelocityOrientationProperty`）计算并叠加一个自然的滚转（Bank）效果，使飞机在转弯时倾斜。
- **`NoiseCalculation.js`**: 噪音计算模块。
  - `calculateAircraftNoise`: 根据源噪音、飞机位置、观察者位置等参数，综合考虑几何扩散、大气吸收和地面效应来计算最终的噪音值。
  - `getFlightPhaseNoise`: 根据飞机的高度、速度和垂直速度判断其飞行阶段（如起飞、爬升、巡航），并返回相应的源噪音基础值。
- **`CustomRouteManager.js`**: 自定义航线管理器。
  - 提供了将航线数据与 CSV 格式相互转换、下载文件、保存到 `localStorage` 等功能。
- **`Loader.js` & `ExtendedRouteLoader.js`**: 数据加载器。
  - 封装了从 `public/data` 目录加载各种 `manifest.json` 和 `.csv` 文件的逻辑。

## 6. 开发与构建

项目使用 `Vite` 作为构建工具。

### 6.1. 安装依赖

```bash
npm install
```

### 6.2. 运行开发服务器

执行以下命令，项目将在 `http://localhost:5173` (或 Vite 指定的其他端口) 上运行。

```bash
npm run dev
```

### 6.3. 构建生产版本

执行以下命令，将项目打包到 `dist` 目录。

```bash
npm run build
```

### 6.4. 预览生产版本

在本地预览构建后的应用。

```bash
npm run preview
``` 
