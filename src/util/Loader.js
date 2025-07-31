import Papa from 'papaparse'
export async function loadAirportPrograms(airportID){
    let url = `${process.env.PUBLIC_URL || ""}/data/airports/${airportID}/manifest.json`
    const res = await fetch(url)
    if(!res.ok) throw new Error(`请求失败 ${res.status} ${res.statusMessage}`)
    return res.json();
}


export async function loadFlightRoute(airport, name){
    let url = `${process.env.PUBLIC_URL || ""}/data/airports/${airport}/route/${name}`
    return new Promise((resolve,reject) =>{
        Papa.parse(url,{
            download:true,
            header:true,
            dynamicTyping:true,
            skipEmptyLines:true,
            complete:(results)=>{
                if(results.errors.length){
                    return reject(results.errors);
                }
                resolve(results.data);
            },
            error:(err)=>{
                reject(err)
            }
        })
    })
}

export async function loadFlightPlan(name){
    // 读取单个航班计划 JSON 文件，如 "sample_flight.json"
    const url = `${process.env.PUBLIC_URL || ""}/data/flight/${name}`;
    const res = await fetch(url);
    if(!res.ok){
        throw new Error(`加载航班计划失败 ${res.status} ${res.statusText}`);
    }
    return res.json();
}

// 通过 manifest.json 或者 import.meta.glob 预加载所有航班计划
// 当 manifest.json 不存在时返回空数组
export async function listFlightPlans(){
    const url = `${process.env.PUBLIC_URL || ""}/data/flight/manifest.json`;
    try{
        const res = await fetch(url);
        if(!res.ok) return [];

        // 有时 dev-server 会返回 index.html（content-type text/html）导致 JSON 解析失败
        const text = await res.text();
        try{
            const json = JSON.parse(text);
            return Array.isArray(json) ? json : [];
        }catch(parseErr){
            // 不是合法 JSON，视为 manifest 不存在
            console.warn("flight manifest 不是合法 JSON，已忽略。若需列出航班，请创建 public/data/flight/manifest.json。")
            return [];
        }
    }catch(e){
        console.warn("无法读取 flight manifest", e);
        return [];
    }
}
