import{configureStore} from "@reduxjs/toolkit";
import cameraMovingReducer from "./cameraMovingSlice";
import airportsReducer from "./airportsSlice"
import flightReducer from "./flightSlice"
import cesiumReducer from "./cesiumSlice"
import performanceReducer from "./performanceSlice"

export const store = configureStore({
    reducer:{
        camera: cameraMovingReducer,
        airports: airportsReducer,
        flight: flightReducer,
        cesium: cesiumReducer,
        performance: performanceReducer,
    }
})
