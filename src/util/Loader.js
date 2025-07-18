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
