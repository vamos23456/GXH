import {createSlice} from "@reduxjs/toolkit";

const flightInitialState = {
    routePoints:[],
    flightStart:false,
    flightSpeed:30,
}

const flightSlice = createSlice({
    name:'flight',
    initialState:flightInitialState,
    reducers:{
        loadData(state,action){
            state.routePoints = action.payload;
        },
        startFlight(state){
            state.flightStart=!state.flightStart;
        },
        reset(state){

        },
        setFlightSpeed(state,action){
            state.flightSpeed = action.payload;
        },
        clearData: ()=>flightInitialState,
    }
    },

)


export const {loadData,startFlight,setFlightSpeed} = flightSlice.actions;
export default flightSlice.reducer;
