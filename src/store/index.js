import{configureStore} from "@reduxjs/toolkit";
import cameraMovingReducer from "./cameraMovingSlice";
import airportsReducer from "./airportsSlice"
import flightReducer from "./flightSlice"

export const store = configureStore({
    reducer:{
        camera: cameraMovingReducer,
        airports: airportsReducer,
        flight: flightReducer,
    }
})
