// State tracking variables
var firstRun = true;                    // Indicates if it's the first run
var hasParams = 1;                   // Flag to check if parameters are available
var isittime = 1;                    // Flag to check if it is time to create the tiles

// Node-related variables
var jsonPath;                        // Path to JSON data
var nNr;                             // Node number (unique identifier)
var nP;                              // Path to the node
var nP2;                             // Alternate node path
var nIV;                             // Interval for node
var iIV;                             // Interval for input tile

// Unit-related variables
var unitName = "";                   // Name of the unit
var unitNr;                          // Unit number of choosen node
var unitNr1;                         // Primary unit number
var oldsubnet = null;
var trendMem = {};                   // Last shown value and direction of every tile value, for the trend arrows
var histMem = null;                  // Recent history of every tile value, for the charts behind the numbers (kept in localStorage)
var histSaved = 0;                   // When histMem was last written to localStorage
var otItems = [];                    // Values of the task named OpenTherm with their history, for its chart pop-up
var otHide = {};                     // Lines switched off in the pop-up, by value name
var otCur = null;                    // Time (history step) under the pop-up's cursor, null = live
var otGeo = null;                    // Time scale of the pop-up's last drawing, to turn a pointer position into a step

// Navigation and interaction variables
var navOpen;                         // Flag to check if sidenav is open
var manNav;                          // Flag for manual navigation control
var gesVal;                          // Array of NEOPixel slider values
var iO;                              // Variable to determine if iFrame is open

// UI and display variables
var html;                            // Holds HTML content for rendering
var html2 = "";                      // buttons = html; sensor tiles = html1; slider + chart = html2; big values = html3
var htmlold = "";                    // Previous HTML content for comparison
var shouldShowOld = false;           // Flag to determine if slider data should be redrawn when window size changes

// Chart and data-related variables
var selectionData = {};               // Stores data for visualation of a device by deviceIndex > valueIndex
var efcArray = [];                    // Array of all the selectionData objects
var cD = [];                         // Array to store chart data
var jStats = false;                  // Flag for stats-related data fetching
var nTh = 0;
var nThX = 1;

// Fetching and control-related variables
var durationF = 10000;                 // Delay for fetching JSON data
var fJ;                              // FetchJson interval
var fetchAbort = new AbortController(); // Controller for aborting fetch requests
let isFetching = false;                 // Flag to track fetch status

// System control and utility constants
const cmD = "control?cmd=";           // Command string prefix
const diV = '</div>';                 // Closing div tag string
var baseUrl = "";                     // Default base URL (empty for now)

// Flags and configuration
var runonce2 = true;                  // Flag for one-time execution logic
var hiddenOverride = false;           // Flag for hidebutton in efc
var isMain = false;                   // Flag to determine if this is the main app
var localEfc = false;                 // Flag to determine if local efc.json is loaded      
var noCors = false;                   // Flag to skip local efc.json fetch if CORS error occurs               

// Miscellaneous variables
var coloumnSet;                       // Column set for UI
var myJson2;                          // JSON object for the sidenav handling
var tsX, tsY, teX, teY, tsTime;       // Time and position-related variables (for touch gesture)
const c = new (window.AudioContext || window.webkitAudioContext)();
var bigLength;                        // Ammount of big tiles (determines the grid size)



// window.addEventListener("load", async () => {
//     await fetchJson(); 
// });

//##############################################################################################################
//      FETCH AND MAKE TILES
//##############################################################################################################
async function fetchJson(vFj) {

    if (inIframe) {
        window.location.href = `/tools`
        return;
    }
    //invert color scheme----------
    try {
        for (const styleSheet of document.styleSheets) {
            for (const rule of styleSheet.cssRules) {
                if (rule.conditionText?.includes("prefers-color-scheme")) {
                    const isLightMode = document.cookie.includes("Col=1");
                    rule.media.mediaText = `(prefers-color-scheme: ${isLightMode ? "light" : "dark"})`;
                }
            }
        }
    } catch (err) {
    }
    if (!isittime) { return; }

    let urlParams = new URLSearchParams(window.location.search);
    myParam = urlParams.get('unit');

    if (urlParams.get('cmd') == "reboot") { window.location.href = window.location.origin + "/tools?cmd=reboot" }
    if (myParam == null) { hasParams = 0; }
    someoneEn = 0;
    if (window.efc) rmImg();


    //----------------------------------------------------------------------------------------------------------get EFC Data
    if (runonce2 && !window.configMode) {
        //if ((hasParams >= 0 && !isMain) || firstRun) {
        // isittime = false
        await getEfcData();
        //isittime = true
        //}
    } else if (selectionData.unit == unitName && isMain) {
        // console.log("------------getting efc data again")
        // await getEfcData(true);
    }
    //----------------------------------------------------------------------------------------------------------get EFC Data

    let stats = window.efc && vFj != 2 ? "?showpluginstats=1" : "";

    if (!jsonPath) { jsonPath = "/json"; }
    let myJson;

    fetchAbort = new AbortController();

    //----------------------------------------------------------------------------------------------------------get JSON Data
    if (isFetching) {
        console.error("[fetchJson] Skipped: previous request still in progress.");
        return;
    }
    isFetching = true;
    // set individual interval for each unit
    if (!window.configMode) {
        durationF = selectionData?.iV ?? 10000;
        nThX = selectionData?.CiV ?? (selectionData?.iV ? 5 : 1); // plugin stats for charts: every 10 s by default
    }

    try {
        const response = await getUrl(jsonPath + (jStats && nTh % nThX === 0 ? stats : ""), {
            controller: fetchAbort,
            signal: fetchAbort.signal
        });
        if (fetchAbort.signal.aborted) return;

        myJson = await response.json();
        unitName = myJson.System['Unit Name'];
        unitNr = myJson.System['Unit Number'];

        if (!window.configMode && isMain) {
            await getEfcUnitData(unitName);
        }

        if (JSON.stringify(selectionData).includes('"chart":1')) {
            if (!jStats) {
                nTh = 0;
                console.log("chart was found!!!!!");
                jStats = true;
                isFetching = false;
                newFJ(1);
                return;
            }
            nTh++;
        } else {
            cD = [];
            jStats = false;
        }
    } catch (error) {
        if (error.name === "AbortError") return;

        if (error.toString().includes("double-quoted")) {
            console.log("Error parsing JSON, falling back to empty stats", error.name);
            jStats = false;
            newFJ();
            return;
        }
    } finally {
        isFetching = false; // Always release the lock
    }
    //----------------------------------------------------------------------------------------------------------get JSON Data

    if (!isittime || !myJson) return;
    html = '';
    let html1 = '', html3 = '', htmlBigS = '';
    let htmlBigFirst = `<div class="bigNum">`
    let htmlBig1 = `<div class="valuesBig" style="font-weight:bold;text-align:left;">`;

    //if (!myJson) return;
    sysInfo = myJson?.System
    let nodeNr = myJson?.System['Unit Number'];
    const rssi =
        myJson.WiFi?.['RSSI'] ??
        myJson['WiFi Station']?.['RSSI'] ??
        myJson['WiFi AP']?.['RSSI'] ??
        null;
    const nodeIP =
    window.location.hostname === "192.168.4.1"
        ? "192.168.4.1"
        : (myJson.nodes.find(n => n.nr === nodeNr)?.ip || "N/A");

    //small addition to detect subnet change for vpn
    const subnet = nodeIP?.match(/^(\d+\.\d+\.\d+)/)?.[1] || null;
    console.log("subnet", subnet, "oldsubnet", oldsubnet);
    if (subnet && subnet !== oldsubnet && oldsubnet !== null) {
        location.reload();
    }
    oldsubnet = subnet;

    const sysPairs = [
        { label: 'Sysinfo of', value: unitName },
        { label: 'Local Time', value: sysInfo['Local Time'] },
        { label: 'Uptime', value: minutesToDhm(sysInfo['Uptime']) },
        { label: 'Load', value: `${sysInfo['Load']}%`, trend: sysInfo['Load'] },
        sysInfo['Internal Temperature'] && {
            label: 'Temp',
            value: `${sysInfo['Internal Temperature']}°C`,
            style: `color: ${sysInfo['Internal Temperature'] > 55 ? 'red' : 'inherit'};`,
            trend: sysInfo['Internal Temperature']
        },
        { label: 'Free Ram', value: sysInfo['Free RAM'], trend: sysInfo['Free RAM'] },
        { label: 'Free Stack', value: sysInfo['Free Stack'], trend: sysInfo['Free Stack'] },
        { label: 'IP Address', value: nodeIP },
        ...(rssi != null ? [{ label: 'RSSI', value: `${rssi} dBm`, trend: rssi }] : []),
        { label: 'Build', value: sysInfo['Build'] },
        { label: 'Eco Mode', value: sysInfo['CPU Eco Mode'] === "true" ? 'on' : 'off' }
    ].filter(Boolean);

    let syshtml = sysPairs.map(pair => `
                <div class="syspair">
                    <div>${pair.label}:</div>
                    <div style="${pair.style || ''}">${pair.value}${pair.trend != null ? trendArrow(`${nodeNr}|sys:${pair.label}`, pair.trend) : ''}</div>
                </div>
            `).join('');

    let [dateBig, clockBig] = myJson.System['Local Time'].split(" ");
    clockBig = clockBig.split(':').slice(0, -1).join(':');
    let [dateY, dateM, dateD] = dateBig.split('-');

    if (!myJson.Sensors.length && !hasParams) {
        html += '<div class="sensorset clickables" onclick="splitOn(); topF();"><div  class="sensors" style="font-weight:bold;">no tasks configured...</div>';
    }
    else {

        // -----------------------------------------------------------------------    Sensors
        otItems = [];
        for (const sensor of myJson.Sensors) {
            //myJson.Sensors.forEach(sensor => {

            const { TaskNumber, TaskDeviceNumber, TaskName, TaskDeviceGPIO1, PluginStats } = sensor;

            if (PluginStats) {
                const existing = cD.find(item => item.device === TaskName);
                existing ? (existing.chart = PluginStats) : cD.push({ device: TaskName, chart: PluginStats });
            }
            //else {cD = [];}

            //console.log("chartData", cD);
            var bigSpan = "";
            let sensorName = TaskName;
            let deviceName = TaskName;
            taskEnabled = sensor.TaskEnabled.toString();
            const [, bgColor] = getComputedStyle(document.body).backgroundColor.match(/\d+/g);

            tBGS = selectionData?.["S"]?.["SBC"] &&
                selectionData?.["S"]?.["SBC"] !== "#000000"
                ? `background:${selectionData?.["S"]?.["SBC"]}${bgColor === "0" ? "80" : ""}`
                : "";


            //this is a bit to confusing when creating events for now
            var sensorName3 = changeNN(sensorName) //replace "_" and "." in device and "BigValue" names

            const htS1 = `sensorset clickables" onclick="playSound(3000), `;

            const htS2 = `<div id="${sensorName}" class="sensors" style="font-weight:bold;">${sensorName3}</div>`;
            exC = [87, 38, 41, 42].includes(TaskDeviceNumber); //all PluginNR in an array that need to be excluded 
            exC2 = !sensor.Type?.includes("Display")

            let isHiddenT = (!hiddenOverride && (selectionData[TaskNumber]?.["A"]?.["hide"] === 1 || sensorName.endsWith("XX")));

            const orderA = selectionData[TaskNumber]?.["A"]?.["order"] || "0";
            const chart = selectionData[TaskNumber]?.["A"]?.["chart"] || 0;
            let efcIDA = `efc:${deviceName}=${TaskDeviceNumber},${TaskNumber}`;
            //chart  

            if (taskEnabled === "true" && (!isHiddenT || chart) && !exC && exC2 && !hasParams) {
                if (chart && window.efc) {
                    html2 += `<div order="${orderA}" id="${efcIDA},1A" class="sensorset chart" style="height:160px;padding:0;"><div style="padding: 4.2px;font-weight: bold;">${sensorName}</div><div style="height:135px"><canvas id="${TaskName}chart" ></canvas></div></div>`;
                }



                if (sensor.TaskValues) {
                    someoneEn = 1;
                    let firstItem = false;
                    let firstItemCheck = false;
                    let firstBigVal = true;

                    //----------------------------------------------------------------------------------------------   TaskValues 
                    // a task named OpenTherm shows every boiler value, in a fixed order and with its own formatting
                    const isOT = /^opentherm$/i.test(TaskName);
                    for (const item of (isOT ? otSort(sensor.TaskValues) : sensor.TaskValues)) {

                        var { ValueNumber, Value, Name, NrDecimals, UoM } = item;


                        //adding an ID for every Tile to be able to access the context menu
                        let efcID = `${efcIDA},${ValueNumber}`;


                        // getting efc data

                        let selectedTaskVal = selectionData?.[TaskNumber]?.[ValueNumber];
                        let overrideSelection = selectionData[TaskNumber]?.["A"]?.["val"];
                        let inv = selectionData[TaskNumber]?.["A"]?.["inv"] || selectedTaskVal?.["inv"];

                        tBG = selectionData[TaskNumber]?.["A"]?.["color"] &&
                            selectionData[TaskNumber]["A"]["color"] !== "#000000"
                            ? `background:${selectionData[TaskNumber]["A"]["color"]}${bgColor === "0" ? "80" : ""}`
                            : "";

                        let taskVal = selectedTaskVal?.["val"] || "";
                        let kindN = UoM ?? (selectedTaskVal?.unit || "");
                        let kindNP = `<span ${UoM ? `title="${UoM}"` : ''} style="background:none;padding-left: 2px;">${kindN}</span>`;
                        let XI = selectedTaskVal?.["noI"] === 1 ? "noI" : "";
                        let order = selectedTaskVal?.["order"] || "0";

                        const sendToValue = selectedTaskVal?.sendTo;
                        const [sendToNr = "", gpio = ""] = (typeof sendToValue === "string" ? sendToValue.split(",") : []) || [];

                        isHidden = (!hiddenOverride && (selectedTaskVal?.["hide"] === 1 || Name.toString().includes("XX")));

                        // Handle range values
                        if (selectedTaskVal?.["range"]) {
                            [slMin, slMax, slStep] = selectedTaskVal["range"].split(",");
                        } else {
                            [slMin, slMax, slStep] = taskVal === "thSlider" ? [5, 35, 1] : [0, 1024, 1];
                        }

                        if (overrideSelection && overrideSelection !== "none" && overrideSelection !== "chart") {
                            sensorName = overrideSelection;
                        } else if (!taskVal || taskVal === "none") {
                            sensorName = TaskName;
                        } else {
                            sensorName = taskVal;
                        }

                        if (!firstItemCheck && (!taskVal || ["", "none", "bigVS"].includes(taskVal) || sensorName === "bigVal")) {
                            firstItemCheck = firstItem = true;
                        }
                        wasUsed = false;

                        if (typeof Value == 'number') {
                            num2Value = Value.toFixed(NrDecimals);
                        }
                        else { num2Value = Value; }
                        const otV = isOT ? otFormat(Name, Value) : null;
                        if (otV) {
                            num2Value = otV.text;
                            kindNP = otV.unit ? `<span style="background:none;padding-left: 2px;">${otV.unit}</span>` : "";
                        }
                        const numV = otV ? otV.num : (typeof Value == 'number' ? parseFloat(num2Value) : NaN);
                        // arrow showing which way the value last moved (compared as displayed, so noise below its decimals is ignored)
                        let trend = isFinite(numV) && !otV?.flag ? trendArrow(`${unitNr}|${efcID}`, num2Value) : "";
                        // faint history chart drawn behind the value
                        let hist = isFinite(numV) ? histSvg(histAdd(`${unitNr}|${efcID}`, numV)) : "";
                        if (isOT) otItems.push(otItem(Name, UoM, NrDecimals, `${unitNr}|${efcID}`, parseFloat(Value)));

                        if (selectedTaskVal?.["noV"] === 1) {
                            itemName = "";
                        }
                        else {
                            itemName = Name.toString();
                        }
                        itemNameChanged = changeNN(itemName);
                        if (otV && itemName) itemNameChanged = otV.label;

                        //empty button State
                        bS = "";
                        //buttons = html; sensor tiles = html1; slider + chart = html2; big values = html3
                        //switch---------------------------------------------------------
                        if (TaskDeviceNumber == 1) {
                            wasUsed = true;
                            if ((itemName === "btnStateC" && Value < 2) || Value === 1) { bS = "on"; }
                            else if (Value === 2) { bS = "alert"; }

                            if (TaskDeviceGPIO1 && (itemName === "State")) {
                                const uttonGP = `${sensorName}|${TaskDeviceGPIO1}`;
                                html += `<div order="${orderA}" id="${efcID}A" class="btnTile ${bS} ${htS1} buttonClick('${uttonGP}', '${Value}')">${htS2}`;

                            } else if (itemName === "pState" && TaskDeviceGPIO1) {
                                const uttonGP = `${sensorName}?${TaskDeviceGPIO1}`;
                                html += `<div order="${orderA}" id="${efcID}A" class="${bS} btnTile push sensorset" 
                                            onpointerdown="if (event.button === 0) { playSound(3000); pushClick('${uttonGP}',1); }" 
                                            onpointerup="pushClick('${uttonGP}',0)">
                                            <div id="${sensorName}" class="sensors" style="font-weight:bold;">${sensorName}</div>
                                        </div>`;

                            } else if (itemName.includes("btnState")) {
                                if (itemName === "ibtnState") { Value = Value == 1 ? 0 : 1; }
                                html += `<div order="${orderA}" id="${efcID}A" id="${sensorName}" class="btnTile ${XI} ${bS} ${htS1}buttonClick('${sensorName}', '${Value}')">${htS2}`;
                            } else {
                                wasUsed = false;
                            }
                        }
                        //dummy---------------------------------------------------------
                        if (TaskDeviceNumber !== 1 && !isHidden && !(sensorName).includes("bigVal")) {
                            if (TaskDeviceNumber !== 33) XI = "noI";
                            wasUsed = true;
                            //button coloring
                            if (inv) Value = Value == 1 ? 0 : 1;
                            if ((kindN === "C" && Value < 2) || Value === 1) { bS = "on"; }
                            else if (Value === 2) { bS = "alert"; }

                            //handle tile hiding of dummy tiles
                            if (["dButtons", "vInput", "pButtons"].some(v => TaskName.includes(v)) && Name.includes("noVal")) {
                                //novalAuto tiles are only shown on larger screens
                                //When isAuto is true, shouldAddTile checks if the window width is at least 450 pixels and if the cookie contains "Two=1".
                                //When isAuto is false, shouldAddTile is always true.
                                const isAuto = Name.includes("noValAuto");
                                const shouldAddTile = isAuto ? (window.innerWidth >= 450 && document.cookie.includes("Two=1")) : true;
                                if (shouldAddTile) {
                                    html += `<div order="${order}" class="sensorset btnTile"></div>`;
                                }
                            }
                            //virtual buttons
                            else if ((sensorName).includes("dButtons")) {
                                if (Value > -1) {

                                    if (gpio) {
                                        getRemoteGPIOState(TaskNumber, sendToNr, gpio, myJson.System['Unit Number'], ValueNumber);
                                    }
                                    if (sendToNr) { itemName = `${itemName}&${sendToNr}G${gpio}`; }
                                    const clickHandler = sendToNr === "A" ? `getNodes('${itemName}')` : `buttonClick('${itemName}')`;
                                    html += `<div order="${order}" id="${efcID}" class="btnTile ${XI} ${bS} ${htS1} ${clickHandler}"><div id="${itemName}" class="sensors ${sendToNr === "A" ? `nodes` : ``}" style="font-weight:bold;">${itemNameChanged}</div></div>`;
                                }
                            }
                            //push buttons
                            else if (sensorName.includes("pButtons") && Value > -1) {
                                html += `<div order="${order}" id="${efcID}" class="${bS} btnTile push sensorset" 
                                            onpointerdown="if (event.button === 0) { playSound(3000); pushClick('${itemName}',1); }" 
                                            onpointerup="if (event.button === 0) {pushClick('${itemName}',0)}">
                                            <div id="${itemName}" class="sensors" style="font-weight:bold;">${itemNameChanged}</div>
                                        </div>`;
                            }
                            //number input
                            else if (sensorName.includes("vInput")) {
                                html += `
                                        <div order="${order}" id="${efcID}" class="sensorset clickables " onclick="getInput(this.children[1].querySelector('input'))">
                                            <div id="${itemName}" class="sensors" style="font-weight:bold;pointer-events:all">
                                                ${itemNameChanged}
                                            </div>
                                            <div class="valWrap">
                                                <input type="number" class="vInputs ${TaskNumber},${ValueNumber}" id="${itemName}_vI" name="${deviceName}" placeholder="${num2Value}" onkeydown="getInput(this)" onclick="event.stopPropagation(); getInput(this,1)">
                                                <div class="kindInput">${kindNP}</div>
                                            </div>
                                        </div>`;
                            }
                            //normal slider
                            else if ((sensorName).includes("vSlider")) {
                                if (TaskDeviceNumber == 2 && itemName != "") { itemNameChanged = deviceName; }
                                num2Value = Number(num2Value).toFixed((slStep.toString().split('.')[1] || '').length);
                                itemName = itemName === "noVal" ? "&nbsp;" : itemName;
                                html2 += `<div order="${order}" id="${efcID}" class="${XI} sensorset"><input type="range" data-unit="${kindN}" min="${slMin}" max="${slMax}" step="${slStep}" value="${num2Value}" id="${itemName}" class="slider sL ${TaskNumber},${ValueNumber}`;
                                //if (sensorName.includes("vSliderSw")) html2 += " swSlider";
                                html2 += sensorName.includes("nvSlider")
                                    ? ` noVal"><div class="sensors" style="align-items: flex-end;"><div style="font-weight:bold;">${itemNameChanged}</div></div></div>`
                                    : `"><div class="sensors" style="align-items: flex-end;"><div style="font-weight:bold;">${itemNameChanged}</div><div class="sliderAmount" style="text-align: right;">${num2Value}${kindNP}</div></div></div>`;
                            }
                            //time slider
                            else if ((sensorName).includes("tSlider")) {
                                if (NrDecimals !== 4) itemName = "For the Time slider the value must have<br>4 decimals!";
                                slT1 = Value.toFixed(4);
                                slT2 = (slT1 + "").split(".")[1];
                                slT1 = Math.floor(slT1);
                                hour1 = Math.floor(slT1 / 60);
                                minute1 = slT1 % 60;
                                const padded1 = minute1.toString().padStart(2, "0");
                                hour2 = Math.floor(slT2 / 60);
                                minute2 = slT2 % 60;
                                const padded2 = minute2.toString().padStart(2, "0");
                                //let itemNameC = changeNN(itemName);
                                const htmlSlider1 = `<input class="slTS slTHU" type="range" min="0" max="1440" step="5" value="`;

                                html2 += `
                                  <div order="${order}" id="${efcID}" class="slTimeSetWrap ${deviceName} ${TaskNumber},${ValueNumber}" style="font-weight:bold;">
                                    ${itemName}
                                    <div class="slTimeText">
                                      <span class="hAmount1">${hour1}</span>:<span class="mAmount1">${padded1}</span>-
                                      <span class="hAmount2">${hour2}</span>:<span class="mAmount2">${padded2}</span>
                                    </div>
                                    <div class="slTimeSet">
                                      ${htmlSlider1}${slT1}" id="${itemName}:L">
                                      ${htmlSlider1}${slT2}" id="${itemName}:R">
                                    </div>
                                  </div>
                                `;

                            }
                            // thermostat slider
                            else if ((sensorName).includes("thSlider") || (sensorName).includes("thermoSlider")) {
                                if (NrDecimals !== 3) itemName = "For the Thermo slider the value<br>must have 3 decimals!";
                                //itemName = changeNN(itemName);
                                slT1 = Value.toFixed(3);
                                slT2 = (slT1 - Math.floor(slT1)) * 100;
                                slT2 = slT2.toFixed(1)
                                slT1 = (Math.floor(slT1) / 10).toFixed(1);
                                //if (Math.floor(slT1) < 10) { slT1N = "&nbsp;" + slT1.toString() }
                                const htmlSlider1 = `type="range" min="${slMin}" max="${slMax}" step="${slStep}" value="`;
                                const thermoSliderAddon = `<div class="noI" style="z-index: 2; position: absolute">${itemName}</div>`;

                                html2 += `
                                  <div order="${order}" id="${efcID}" class="slTimeSetWrap ${deviceName} ${TaskNumber},${ValueNumber}" style="font-weight:bold;">
                                    ${thermoSliderAddon}
                                    <div class="slTimeText">
                                      <div class="even">&#9728;&#xFE0E;<span class="isT">${slT1}</span>°C</div>
                                      <div class="even">&#9737;&#xFE0E;<span class="setT">${slT2}</span>°C</div>
                                    </div>
                                    <div id="${itemName}" class="slTimeSet">
                                      <input class="slTHU thermO ${XI}" ${htmlSlider1}${slT2}" id="setpoint">
                                      <input class="slider noI thT" ${htmlSlider1}${slT1}" id="${itemName}">
                                    </div>
                                  </div>
                                `;
                            }
                            //neopixel slider
                            else if (sensorName.includes("nPix")) {
                                // Determine the type of the range based on the value of itemName
                                const rangeType = ['H', 'S', 'V'].includes(kindN.toUpperCase()) ? kindN.toUpperCase() : 'H';

                                // Create the HTML element with a range input, depending on the type
                                html2 += `<div order="${order}" id="${efcID}" class="${XI} sensorset" style="padding:0;"><input type="range" max="${rangeType === 'H' ? 359 : 100}" min="0" value="${num2Value}" id="${deviceName}?${rangeType}" class="sL npSl ${TaskNumber},${ValueNumber} np${rangeType} noVal"></div>`;
                            }
                            else { wasUsed = false; }
                        }
                        //big values---------------------------------------------------------

                        if (sensorName.includes("bigVal")) {
                            wasUsed = true;


                            if (firstBigVal) {
                                firstBigVal = false;
                                html3 += htmlBigFirst;
                            }

                            let htmlBig2 = `<div order="${order}" id="${efcID}" style="${tBG}" class="bigNumWrap `;

                            if (!isHidden) {
                                // if (sensor.TaskValues.length === 3) { //&& !sensor.TaskValues.some(item => isHidden)) {
                                //     bigSpan = "big3";
                                // }

                                html3 += htmlBig2 + bigSpan + `">`;
                                let htS3 = `${htmlBig1}${itemName}</div><div id="`;
                                const itemLower = itemName.toLowerCase();

                                if (itemLower.includes("clock") || itemLower.includes("uhr")) {
                                    html3 += `${htS3}clock" class="valueBig">${clockBig}</div></div>`;
                                }
                                else if (itemLower.includes("datum")) {
                                    html3 += `${htS3}date" class="valueBig">${dateD}.${dateM}</div></div>`;
                                }
                                else if (itemLower.includes("date")) {
                                    html3 += `${htS3}date" class="valueBig">${dateM}-${dateD}</div></div>`;
                                }
                                else if (itemLower.includes("year") || itemLower.includes("jahr")) {
                                    html3 += `${htS3}year" class="valueBig">${dateY}</div></div>`;
                                }
                                else if (itemName.includes("noVal")) {
                                    html3 += `${htmlBig1}</div><div class="valueBig"></span></div></div>`;
                                }
                                else {
                                    html3 += `${htmlBig1}${itemNameChanged}${trend}</div><div class="valueBig">${num2Value}${kindNP}</div>${hist}</div>`;
                                }
                            }
                        }
                        if (taskVal.includes("bigVS") && !sensorName.includes("bigVal")) {
                            const htmlBig2 = `<div order="${order}" id="efc:bigSingle=${TaskDeviceNumber},${TaskNumber},${ValueNumber}" style="${tBGS}" class="bigNumWrap bigSingles `;
                            htmlBigS += htmlBig2 + bigSpan + `">`;
                            if (isHidden) {
                                htmlBigS += `${htmlBig1}</div><div class="valueBig"></div></div>`;
                            } else {
                                htmlBigS += `${htmlBig1}${itemNameChanged}${trend}</div><div class="valueBig">${num2Value}${kindNP}</div>${hist}</div>`;
                            }

                        }


                        // if all items with a specific declaration are processed do the rest---------------------------------------------------------
                        if (!wasUsed) {
                            //output clock
                            if (TaskDeviceNumber == 43) {
                                if (firstItem) {
                                    if (Value === 1) { bS = "on"; }
                                    html += `<div order="${orderA}" id="${efcID}A" class="btnTile ${bS} sensorset clickables" onclick="playSound(3000); splitOn(${TaskNumber}); topF();">
                                                <div class="sensors" style="font-weight:bold;">${sensorName}</div>
                                                <div class="odd" style="font-size: 20pt;">&#x23F2;&#xFE0E;</div>
                                            </div></div>`;
                                }
                            }
                            else if (overrideSelection !== "bigVal" && !isHiddenT) {
                                if (firstItem) {
                                    html1 += `<div order="${orderA}" id="${efcID}A" class="${isOT ? `sensorset clickables" onclick="otOpen()` : `${htS1}buttonClick('${sensorName}')`}" style="${tBG}">${htS2}`;
                                }

                                if (!isHidden || taskVal.includes("bigVS")) { // || taskVal.includes("chart")) {
                                    if (TaskDeviceNumber === 81) {
                                        html1 += `
                                            <div id="${efcID}" class="cron">
                                                <div>${itemNameChanged}</div>
                                                <div style="font-size: 10pt;">${Value}</div>
                                            </div>`;
                                    } else {
                                        html1 += `
                                            <div id="${efcID}" class="row">${hist}
                                                <div class="odd">${itemNameChanged}</div>
                                                <div class="even ${otV?.cls || ''}">${num2Value}${kindNP}${trend}</div>
                                            </div>`;
                                    }
                                }
                            }
                        }
                        firstItem = false;

                    };
                    html += diV
                    html1 += diV;
                    html3 += diV;


                    //sorting button and value tiles
                    // if (!document.cookie.includes("Sort=1")) {
                    //     html += html1;
                    //     html1 = '';
                    // }
                }
                else {
                    html1 += `
                      <div order="${orderA}" id="${efcIDA},1A" class="sensorset clickables" onclick="buttonClick('${sensorName}')">
                        <div class="sensors" style="font-weight:bold;">${sensorName}</div>
                        <div></div><div></div>
                      </div>
                    `;
                    someoneEn = 1;
                    document.getElementById('sensorList').innerHTML = html1;
                }
            }
        };
        if (!someoneEn && !hasParams) {
            html += '<div class="sensorset clickables" onclick="splitOn(); topF();"> <div class="sensors" style="font-weight:bold;">no tasks enabled or visible...</div>';
        }
    }
    html += html1;

    //wrap bigValues singleMode
    if (htmlBigS) {
        let htmlBigSingles = '';
        htmlBigSingles = htmlBigFirst + htmlBigS + diV;
        html3 += htmlBigSingles;
    }

    document.getElementById('sysInfo').innerHTML = syshtml;
    document.getElementById('sensorList').innerHTML = html;



    const shouldShow = document.getElementById('allList')?.offsetWidth > 400;
    if (htmlold !== html2 || shouldShow !== shouldShowOld) {
        if (window.efc && !configMode) {
            snapshotAllCanvases();
        };
        document.getElementById('sliderList').innerHTML = orderFunction(html2);
        chartInstances = {};
    }
    shouldShowOld = shouldShow
    htmlold = html2;
    html2 = "";

    document.getElementById('bigNumber').innerHTML = html3;
    histSave();
    otDraw();

    //Things that only need to run once
    if (firstRun) {
        if (!document.cookie.includes("Snd=")) mC("Snd");

        // Keep fetching JSON data every durationF ms
        clearTimeout(fJ);
        fJ = setInterval(fetchJson, durationF);

        unitNr1 = myJson.System["Unit Number"];
        initIP = nodeIP === "(IP unset)" ? "192.168.4.1" : nodeIP;

        nP2 = `http://${initIP}/devices`;
        nP = `http://${initIP}/tools`;
        myJson2 = myJson;
        getNodes();
        longPressS();
        longPressN();
        addEonce();

        firstRun = false;
    }
    // Set unit symbol if unit number matches
    //styleU = unitNr === unitNr1 ? "&#9750;&#xFE0E;" : "";
    styleU = unitNr === unitNr1 ? (isMain === false ? "&#8857;&#xFE0E;" : "&#9750;&#xFE0E;") : "";
    if (localEfc && unitNr != unitNr1) styleU = "*" + styleU;

    // Update unit display if there are no parameters
    if (!hasParams) {
        // heartbeat dot: rebuilt on every refresh so its pulse replays; greys out after 3 missed refreshes
        document.getElementById("unitId").innerHTML = `<span class="hb" style="--hbS:${durationF * 3}ms"></span>${styleU}${unitName} <span class="numberUnit"> (${rssi})</span>`;
        document.getElementById("unitT").innerHTML = `${styleU}${unitName}`;
    }
    if (unitNr === unitNr1) myJson2 = myJson;
    if (vFj == 1) getNodes(undefined, undefined, "ch");
    paramS();
    changeCss();
    resizeText();
    if (window.efc && cD.length) makeChart();
    if (!window.configMode) { longPressB(); }
}

//##############################################################################################################
//      order the tiles
//##############################################################################################################
function orderFunction(html) {
    let tempContainer = document.createElement('div');
    tempContainer.innerHTML = html;

    let divs = [...tempContainer.children];

    let positiveDivs = divs.filter(div => (parseInt(div.getAttribute('order')) || 0) > 0)
        .sort((a, b) => parseInt(a.getAttribute('order')) - parseInt(b.getAttribute('order')));

    let zeroDivs = divs.filter(div => (parseInt(div.getAttribute('order')) || 0) === 0);

    let negativeDivs = divs.filter(div => (parseInt(div.getAttribute('order')) || 0) < 0)
        .sort((a, b) => parseInt(b.getAttribute('order')) - parseInt(a.getAttribute('order')));

    return [...positiveDivs, ...zeroDivs, ...negativeDivs].map(div => div.outerHTML).join('');
}
//##############################################################################################################
//      get remote GPIO state
//##############################################################################################################

//FixIt: This might lead to issues for then timing out (1,8s) to often (see fetchJson) schould also run sequentially?
async function getRemoteGPIOState(taskNum, unitToNum, gpioNum, unitFromNum, valueNum) {
    const url = Number(unitToNum) === unitNr1
        ? `${cmD}SendTo,${unitFromNum},'taskvalueset,${taskNum},${valueNum},[Plugin%23GPIO%23Pinstate%23${gpioNum}]'`
        : `${cmD}SendTo,${unitToNum},'SendTo,${unitFromNum},"taskvalueset,${taskNum},${valueNum},\\[Plugin%23GPIO%23Pinstate%23${gpioNum}\\]"'`;
    return await getUrl(url);
}

//##############################################################################################################
//      replace _ and .
//##############################################################################################################

function changeNN(nn) {
    return nn
        .replace(/\?.*$/, "")   // remove "?" and everything after
        .replace(/\&.*$/, "")   // remove "&" and everything after
        .replace(/_/g, " ")     // replace "_" with space
        .replace(/(?<!\d)\.(?!\d)/g, "-<br>"); // replace "." with "-<br>"
}

//##############################################################################################################
//      ADJUST THE STYLING
//##############################################################################################################
function changeCss() {
    let x = " auto";
    let m = "";
    let y, z;
    var numSl = document.querySelectorAll('.chart, input[type=range]').length;
    if (!numSl) { document.getElementById("allList").classList.add('allExtra'); }
    else { document.getElementById("allList").classList.remove('allExtra'); }
    var list3 = document.querySelectorAll(".bigNum");
    var sList = document.getElementById("sensorList");
    var numSet = sList.getElementsByClassName('sensorset').length;
    //var bigLength = 0;

    // find the largest group size
    bigLength = Math.max(...Array.from(list3, div => div.children.length));
    if (bigLength < 2 && cD.length) bigLength = 2;
    if (selectionData?.G > 0) {
        bigLength = selectionData.G;
    }
    console.log("bigLength", bigLength);


    z = 0;
    if (!list3.length) z = numSet; //if there are no big values orient on number of "normal" tiles
    if (bigLength == 4 || z > 9) {
        y = x + x + x + x;
        coloumnSet = 4;
    }
    else if (bigLength == 3 || z > 4) {
        y = x + x + x;
        coloumnSet = 3;
    }
    else if (bigLength == 2 || z > 1) {
        y = x + x;
        coloumnSet = 2;
    }
    else if ((bigLength == 1 && numSet < 2) || (z < 2 && !list3.length)) {
        y = x;
        // m = "important" 
        if (list3.length) {
            list3.forEach(item => item.classList.add('bigNumOne'));
        }
        coloumnSet = 1;
    }
    else {
        y = x + x;
        coloumnSet = 2;
    }

    let isttwo = false;
    widthLimit = coloumnSet * 150 + (coloumnSet * (window.innerHeight / 100));
    if (window.innerWidth < widthLimit || (document.cookie.includes("Two=1") && !selectionData?.G) || selectionData?.G == 2) {
        isttwo = true;

        if (bigLength > 1 || numSet > 1) {
            coloumnSet = 2; y = x + x
            bigLength = 2;
        }
    }
    //for only charts visible calculate the width according to the efc
    document.querySelectorAll(".chart").forEach(chart => {
        chart.style.width = `calc(${150 * bigLength}px + ${bigLength - 1}vh)`;
    });


    // append missing tiles with order starting from 1
    list3.forEach(group => {
        let orderCounter = 5;

        while (group.children.length < bigLength || (group.children.length % bigLength !== 0 && bigLength != 2)) {
            let newDiv = document.createElement('div');
            newDiv.className = 'bigNumWrap';
            newDiv.setAttribute('order', orderCounter += 2); // Assign increasing order
            group.appendChild(newDiv);
        }
    });

    // tiles with 4 or more values are two rows high; the others spread their values over one row.
    // A tile with many values (OpenTherm) takes as many rows as it needs at ~21px per value.
    // Tiles are spread over the columns so the tallest column is as short as possible: each tile
    // goes into the shortest column, first in display order, and if placing the tallest tiles first
    // gives fewer rows, that split is used instead. Inside a column tiles keep their display order,
    // and columns are ordered by their first tile. Equal tiles end up in plain row-by-row order.
    // Tiles get an explicit grid area, and extra tiles fill each column up to the tallest one.
    sList.innerHTML = orderFunction(sList.innerHTML);
    let anyVals = false;
    const tiles = Array.from(sList.children, (el, i) => {
        const n = el.querySelectorAll('.row, .cron').length;
        if (n) anyVals = true;
        el.classList.toggle('tall', n >= 4);
        return { el, i, span: n < 4 ? 1 : Math.max(2, Math.ceil((34 + n * 21) / 104)) };
    });
    const split = list => {
        const cols = Array.from({ length: coloumnSet }, () => ({ h: 0, t: [] }));
        for (const tile of list) {
            const col = cols.reduce((m, c) => c.h < m.h ? c : m);
            col.h += tile.span;
            col.t.push(tile);
        }
        return cols;
    };
    let cols = split(tiles);
    const byHeight = split([...tiles].sort((p, q) => q.span - p.span));
    const tallest = cs => Math.max(...cs.map(c => c.h));
    if (tallest(byHeight) < tallest(cols)) cols = byHeight;
    cols.forEach(c => c.t.sort((p, q) => p.i - q.i));
    cols.sort((p, q) => (p.t[0]?.i ?? Infinity) - (q.t[0]?.i ?? Infinity));
    cols.forEach((c, ci) => {
        let r = 1;
        for (const tile of c.t) {
            tile.el.style.gridRow = `${r} / span ${tile.span}`;
            tile.el.style.gridColumn = `${ci + 1}`;
            r += tile.span;
        }
    });
    sList.classList.toggle('valTiles', anyVals);
    const rows = tallest(cols);
    const colH = cols.map(c => c.h);

    //calculate and add extra tiles
    if (coloumnSet != 1) {
        colH.forEach((h, c) => {
            for (let r = h; r < rows; r++) {
                sList.innerHTML += `<div order="0" class="sensorset" style="grid-row:${r + 1};grid-column:${c + 1}"></div>`
            }
        });
    }

    // order child elements after all groups are equalized
    document.querySelectorAll("#sensorList").forEach(div => {
        div.innerHTML = orderFunction(div.innerHTML); // Apply ordering after adding missing tiles
    });

    list3.forEach(div => {
        div.innerHTML = orderFunction(div.innerHTML); // Apply ordering after adding missing tiles

        let children = Array.from(div.children);
        if (children.length === 3) {
            children.forEach(child => child.classList.add('big3'));
        }
    });


    if (isttwo) {
        const elements = document.querySelectorAll(".big3");
        elements.forEach(el => el.classList.add("bigSpan"));
    }

    sList.style.setProperty('grid-template-columns', y);
    list3.forEach(item => {
        item.style.setProperty('grid-template-columns', y);
    });

    // //calculate and add extra tiles
    // if (numSet % coloumnSet != 0 && coloumnSet != 1) {
    //     calcTile = coloumnSet - (numSet - coloumnSet * Math.floor(numSet / coloumnSet));
    //     for (let i = 1; i <= calcTile; i++) {
    //         sList.innerHTML += '<div order="0" class="sensorset"></div>'
    //     }
    // }

    if (coloumnSet == 2 && bigLength == 1) {
        document.getElementsByClassName('bigNum')[0].appendChild(Object.assign(document.createElement('div'), { className: 'bigNumWrap' }));
    }

    document.getElementById('sensorList').innerHTML = sList.innerHTML;
}

//##############################################################################################################
//      ADD ADDITIONAL STUFF
//##############################################################################################################
function paramS() {
    var sliders = document.querySelectorAll(".slTHU");
    sliders.forEach(slider => {
        slider.addEventListener("input", updateSlTS);
        slider.addEventListener('change', sliderChTS);
        slider.addEventListener("pointerup", (event) => { iIV = setTimeout(blurInput, 1000) });
    });
    var sliders = document.querySelectorAll(".sL");
    sliders.forEach(slider => {
        slider.addEventListener('input', updateSlider);
        slider.addEventListener('change', sliderChange);
        slider.addEventListener("pointerup", (event) => { iIV = setTimeout(blurInput, 1000) });
    });
    neoS = document.querySelectorAll(".npS");
    neoS.forEach(sID => {
        hVal = document.getElementById(sID.id.split("?")[0] + '?H')?.value;
        vVal = document.getElementById(sID.id.split("?")[0] + '?V')?.value || 20;
        if (vVal < 20) vVal = 20;
        sID.style.backgroundImage = 'linear-gradient(to right, hsl(0,0%,' + vVal + '%),hsl(' + hVal + ',100%,50%))';
    });
    if (window.efc) {
        addContext();
    }
}

//##############################################################################################################
//      EVENTLISTENERS THAT NEED TO BE ADDED ONCE
//##############################################################################################################
function addEonce() {
    document.addEventListener('touchstart', (e) => {
        if (e.touches.length > 1) return; // Ignore multi-finger touches
        tsTime = Date.now();
        tsX = e.touches[0].screenX;
        tsY = e.touches[0].screenY;
    });

    document.addEventListener('touchend', (e) => {
        if (e.changedTouches.length > 1) return;

        const teTime = Date.now();
        teX = e.changedTouches[0].screenX;
        teY = e.changedTouches[0].screenY;

        const dx = teX - tsX;
        const dy = teY - tsY;
        const dt = teTime - tsTime;

        const horizontalSwipe = Math.abs(dx) > 40 && Math.abs(dy) < 30 && dt < 300;

        if (horizontalSwipe) {
            if (dx > 0 && !navOpen) openNav();   // swipe right to open
            if (dx < 0 && navOpen) closeNav();   // swipe left to close
        }
    });

    document.addEventListener('mousemove', e => {
        if (!manNav && !navOpen) {
            if (e.clientX < 10 && document.getElementById('mySidenav').offsetLeft === -280) openNav()
            //if (e.clientX >280 && document.getElementById('sysInfo').offsetHeight === 0) closeNav()
        }
    })
    document.getElementById('mySidenav').addEventListener('mouseleave', e => {
        if (!manNav) {
            closeNav()
        }
    })

    if (window.efc) {
        createMenu();
    }
}

//##############################################################################################################
//      TOUCHSLIDE TO OPEN SIDENAV
//##############################################################################################################
function checkDirection() {
    touchtime = msTe - msTs
    touchDistX = teX - tsX
    touchDistY = teY - tsY
    if (teX < tsX && navOpen) {
        if (Math.abs(touchDistX) > 40 && Math.abs(touchDistY) < 30 && touchtime < 250) closeNav()
    }
    if (teX > tsX && !navOpen) {
        if (Math.abs(touchDistX) > 40 && Math.abs(touchDistY) < 30 && touchtime < 250) openNav()
    }
}

//##############################################################################################################
//      TIMESLIDER UPDATE VALUES
//##############################################################################################################
function updateSlTS(event) {
    isittime = 0;
    const slider = event.target;
    const isSetpoint = slider.id === "setpoint";
    const slTimeSetWrap = slider.closest(".slTimeSetWrap");

    if (isSetpoint) {
        const amount = slTimeSetWrap.querySelector(".slTimeText .setT");
        amount.textContent = Number(slider.value).toFixed(1);
        return;
    }

    const nuM = slider.id.slice(-1) === "L" ? 1 : 2;
    const amount = slTimeSetWrap.querySelector(`.hAmount${nuM}`);
    const amount2 = slTimeSetWrap.querySelector(`.mAmount${nuM}`);

    const hours = Math.floor(slider.value / 60);
    const minutes = slider.value % 60;

    amount.textContent = hours;
    amount2.textContent = minutes.toString().padStart(2, "0");
}

//##############################################################################################################
//      NORMAL SLIDER UPDATE VALUES
//##############################################################################################################
function updateSlider(event) {
    //NrofSlides++;
    isittime = 0;

    const slider = event.target;
    //const currVal = slider.attributes.value.nodeValue;

    // Update slider value display if not marked "noVal"
    if (!slider.className.includes("noVal")) {
        const amount = slider.closest("div.sensorset").querySelector(".sliderAmount");

        const stepPrecision = slider.step.includes(".")
            ? slider.step.split(".")[1].length
            : 0;
        const slA = Number(slider.value).toFixed(stepPrecision);

        amount.firstChild.textContent = slA;
    }

    // Handle "npSl" slider type
    if (slider.classList[1] === "npSl") {
        const sliderId = slider.id.split("?")[0];

        const hVal = document.getElementById(`${sliderId}?H`)?.value;
        const sVal = document.getElementById(`${sliderId}?S`)?.value;
        let vVal = document.getElementById(`${sliderId}?V`)?.value || 0;

        gesVal = [hVal, sVal, vVal];

        // Update saturation gradient if H and S values exist
        if (hVal && sVal) {
            vVal = Math.max(vVal, 20);
            const sGrad = document.getElementById(`${sliderId}?S`);
            sGrad.style.backgroundImage = `linear-gradient(to right, hsl(0,0%,${vVal}%), hsl(${hVal},100%,50%))`;
        }
    }
}

//##############################################################################################################
//      TIMESLIDER SEND EVENT ON CHANGE
//##############################################################################################################
function sliderChTS(event) {
    playSound(4000);
    const slider = event.target;
    const slTName = slider.parentNode.parentNode;
    const slTNameID = slider.parentNode.id;
    const sliderId = slider.id.split(":")[0];
    const LorR = slider.id.split(":")[1];
    const slClass2 = slTName.classList[2];
    const slClass1 = slTName.classList[1];
    const sliderValue = event.target.value;
    // thermoslider
    if (sliderId === "setpoint") {
        const isT = parseFloat(slider.closest(".slTimeSetWrap").querySelector(".isT").textContent);
        const setTvalue = (isT * 10) + (sliderValue / 100);
        const commandBase = `taskvalueset,${slClass2},${setTvalue}`;
        const eventBase = `event,${slTNameID}Event=${sliderValue * 10}`;

        if (unitNr === unitNr1) {
            getUrl(`${cmD}${commandBase}`);
            getUrl(`${cmD}${eventBase}`);
        } else {
            getUrl(`${cmD}SendTo,${nNr},"${commandBase}"`);
            getUrl(`${cmD}SendTo,${nNr},"${eventBase}"`);
        }
        // timeslider
    } else {
        const isLeft = LorR === "L";
        const secVal = document.getElementById(isLeft ? `${sliderId}:R` : `${sliderId}:L`).value;
        const paddedSecVal = secVal.toString().padStart(4, "0");
        const combinedValue = isLeft
            ? `${sliderValue}.${paddedSecVal}`
            : `${secVal}.${sliderValue.toString().padStart(4, "0")}`;
        const commandBase = `taskvalueset,${slClass2},${combinedValue}`;
        const eventBase = `event,${sliderId}Event=${combinedValue}`;

        if (unitNr === unitNr1) {
            getUrl(`${cmD}${commandBase}`);
            getUrl(`${cmD}${eventBase}`);
        } else {
            getUrl(`${cmD}SendTo,${nNr},"${commandBase}"`);
            getUrl(`${cmD}SendTo,${nNr},"${eventBase}"`);
        }
    }
}

//##############################################################################################################
//      NORMAL SLIDER SEND EVENT ON CHANGE
//##############################################################################################################
function sliderChange(event) {
    playSound(4000);

    const slider = event.target;
    //const maxVal = parseFloat(slider.max);
    //const minVal = parseFloat(slider.min);
    let slA = slider.value;
    //let OnOff = "";
    //const isSwSlider = slider.classList[3] === "swSlider";
    const isNpSlider = slider.classList[1] === "npSl";

    // Handle single-slider specific logic
    // if (NrofSlides === 1 && isSwSlider) {
    //     const threshold = (maxVal - minVal) / 10;

    //     if (slA > (maxVal - threshold) && currVal !== maxVal) {
    //         slA = maxVal;
    //         OnOff = ",1";
    //         isittime = 1;
    //         setTimeout(fetchJson, 500);
    //     }

    //     if (slA < (minVal + threshold) && currVal !== minVal) {
    //         slA = minVal;
    //         OnOff = ",0";
    //         isittime = 1;
    //         setTimeout(fetchJson, 500);
    //     }
    // }

    // Simplify slider ID handling
    const sliderId = (slider.id.match(/\?/g) || []).length >= 3 || slider.classList[1] == 'npSl'
        ? slider.id.split("?")[0]
        : slider.id;

    // Filter `gesVal` if defined
    if (gesVal) {
        gesVal = gesVal.filter(Boolean);
    }

    // Build command strings
    const taskValueSetCmd = `taskvalueset,${slider.classList[2]},${slA}`;
    const eventCmd = isNpSlider
        ? `event,${sliderId}Event=${gesVal}`
        : `event,${sliderId}Event=${slA}`; //`event,${sliderId}Event=${slA},${OnOff}`;

    if (unitNr === unitNr1) {
        getUrl(`${cmD}${taskValueSetCmd}`);
        getUrl(`${cmD}${eventCmd}`);
    } else {
        getUrl(`${cmD}SendTo,${nNr},"${taskValueSetCmd}"`);
        getUrl(`${cmD}SendTo,${nNr},"${eventCmd}"`);
    }

    //NrofSlides = 0;
}

//##############################################################################################################
//      NORMAL BUTTON EVENT
//##############################################################################################################
function buttonClick(sensorName) {
    console.log("Button clicked:", sensorName);
    // Handle "dButtons" sending to other nodes
    if (sensorName.includes("&")) {
        const [utton2, nodeInfo] = sensorName.split("&");
        const [nNr2, gpioNr] = nodeInfo.split("G");
        const isGPIOToggle = gpioNr && !gpioNr.endsWith("L");
        if (unitNr == nNr2) {
            if (isGPIOToggle) {
                getUrl(`${cmD}GPIOToggle,${gpioNr}`);
            } else {
                getUrl(`${cmD}event,${utton2}Event`);
            }
        } else {
            if (isGPIOToggle) {
                getUrl(`${cmD}SendTo,${nNr2},"GPIOToggle,${gpioNr}"`);
            } else {
                getUrl(`${cmD}SendTo,${nNr2},"event,${utton2}Event"`);
            }
        }
    }
    // Handle button events via "switch plugin"
    else if (sensorName.includes("|")) {
        const [uN, gpioNr] = sensorName.split("|");

        if (unitNr === unitNr1) {
            getUrl(`${cmD}GPIO,${gpioNr},[Plugin%23GPIO%23Pinstate%23${gpioNr}]`);  //workaround to set gpio to output
            getUrl(`${cmD}GPIOToggle,${gpioNr}`);
            getUrl(`${cmD}event,${uN}Event`);
        } else {
            getUrl(`${cmD}SendTo,${nNr},"GPIO,${gpioNr},\\[Plugin%23GPIO%23Pinstate%23${gpioNr}\\]"`); //workaround to set gpio to output
            getUrl(`${cmD}SendTo,${nNr},"GPIOToggle,${gpioNr}"`);
            getUrl(`${cmD}SendTo,${nNr},"event,${uN}Event"`);
        }
    }
    // Handle normal button events via "dButtons"
    else {
        const eventCmd = `event,${sensorName}Event`;

        if (unitNr === unitNr1) {
            getUrl(cmD + eventCmd);
        } else {
            getUrl(`${cmD}SendTo,${nNr},"${eventCmd}"`);
        }
    }

    // Refresh 
    setTimeout(() => newFJ(2), 500);
}

//##############################################################################################################
//      PUSH BUTTON EVENT
//##############################################################################################################
function pushClick(sensorName, b) {
    isittime = b === 0 ? 1 : 0;
    if (b === 0) playSound(1000);

    if (sensorName.includes("?")) {
        const gpioNr = sensorName.split("?")[1];
        const pcmd = `${cmD}gpio,${gpioNr},${b}`;
        if (unitNr === unitNr1) {
            getUrl(pcmd);
        } else {
            getUrl(`${cmD}SendTo,${nNr},"${pcmd}"`);
        }
    } else if (sensorName.includes("&")) {
        const [utton2, nNr2] = sensorName.split("&");
        getUrl(`${cmD}SendTo,${nNr2},"event,${utton2}Event=${b}"`);
    } else {
        const eventCmd = `event,${sensorName}Event=${b}`;
        if (unitNr === unitNr1) {
            getUrl(cmD + eventCmd);
        } else {
            getUrl(`${cmD}SendTo,${nNr},"${eventCmd}"`);
        }
    }
}

//##############################################################################################################
//      INPUT TILES EVENT
//##############################################################################################################
function getInput(ele, initalCLick) {
    console.log(event.key, ele.id)
    if (event.type === 'click') {
        isittime = 0;
        iIV = setTimeout(blurInput, 8000);
        ele.addEventListener('blur', (event) => {
            clearTimeout(iIV)
            isittime = 1;
            setTimeout(() => newFJ(2), 400);
        });
    }
    if (ele.value.length > 12) { ele.value = ele.value.slice(0, 12); }
    if (event.key === 'Enter' || event.type === 'click' && !initalCLick) {
        isittime = 1;
        if (ele.value) {
            playSound(4000);
            // Dynamic task value command
            const taskValueSetCmd = `taskvalueset,${ele.classList[1]},${ele.value}`;

            if (unitNr === unitNr1) {
                getUrl(cmD + taskValueSetCmd);
            } else {
                getUrl(`${cmD}SendTo,${nNr},"${taskValueSetCmd}"`);
            }

            buttonClick(ele.id.split('_vI')[0]);
        }
        else { setTimeout(() => newFJ(2), 400); }
        clearTimeout(iIV);
    }
    else if (event.key === 'Escape') {
        console.log("dqwdqwdqwdqwdqdqd")
        document.getElementById(ele.id).value = "";
    }
    else {
        clearTimeout(iIV); iIV = setTimeout(blurInput, 5000);
    }
}

// function getInput(ele, initialClick) {
//     ele.addEventListener('click', (e) => {
//         if (e.type === 'click') {
//             isittime = 0;
//             iIV = setTimeout(blurInput, 8000);
//             ele.addEventListener('blur', (event) => {
//                 clearTimeout(iIV);
//                 isittime = 1;
//                 setTimeout(fetchJson, 400);
//             });
//         }

//         // Truncate the value if it exceeds 12 characters
//         if (ele.value.length > 12) {
//             ele.value = ele.value.slice(0, 12);
//         }

//         // Handle 'Enter' or 'click' event with 'initialClick' flag
//         if ((e.key === 'Enter' || e.type === 'click' && !initialClick)) {
//             isittime = 1;

//             if (ele.value) {
//                 playSound(4000);

//                 // Dynamic task value command
//                 const taskValueSetCmd = `taskvalueset,${ele.classList[1]},${ele.value}`;

//                 if (unitNr === unitNr1) {
//                     getUrl(cmD + taskValueSetCmd);
//                 } else {
//                     getUrl(`${cmD}SendTo,${nNr},"${taskValueSetCmd}"`);
//                 }

//                 buttonClick(ele.id);
//             } else {
//                 setTimeout(fetchJson, 400);
//             }
//             clearTimeout(iIV);
//         }
//         // Handle Escape key press to clear the input value
//         else if (e.key === 'Escape') {
//             document.getElementById(ele.id).value = "";
//         }
//         // If no condition is met, set a timeout for blur
//         else {
//             clearTimeout(iIV);
//             iIV = setTimeout(blurInput, 5000);
//         }
//     });
//     console.log("isittime", isittime)
// }

//##############################################################################################################
//      BLUR INPUT
//##############################################################################################################
function blurInput() {
    isittime = 1;
}

//##############################################################################################################
//      OPEN THE SIDENAV
//##############################################################################################################
function openNav(whatisit) {
    navOpen = 1;
    if (whatisit) manNav = 1;
    clearInterval(nIV);
    nIV = setInterval(getNodes, 10000);
    const sideNav = document.getElementById('mySidenav');
    if (sideNav.offsetLeft === -280) {
        if (window.configMode) {
            clearInterval(nIV);
            extraConfig();
        } else {
            getNodes();
        }
        sideNav.style.left = "0";
    } else {
        closeNav();
    }
}

//##############################################################################################################
//      CLOSE THE SIDENAV
//##############################################################################################################
function closeNav() {
    manNav = 0;
    navOpen = 0;
    clearInterval(nIV);
    document.getElementById("mySidenav").style.left = "-280px";
}

//##############################################################################################################
//      OPEN SYTEM INFO
//##############################################################################################################
function openSys() {
    if (document.getElementById('sysInfo').offsetHeight === 0) {
        document.getElementById('menueWrap1').style.flexShrink = "0";
        document.getElementById('sysInfo').style.height = "180px";
    } else {
        document.getElementById('sysInfo').style.height = "0";
        document.getElementById('menueWrap1').style.flexShrink = "999";
    }
}

//##############################################################################################################
//      NODES - MAKE A LIST FOR THE SIDENAV
//##############################################################################################################
async function getNodes(sensorName, allNodes, ch) {

    let html4 = '';
    let i = -1;

    if (!ch && unitNr !== unitNr1) {
        response = await getUrl(`/json`);
        myJson2 = await response.json();
    }
    if (!myJson2) return;
    myJson2.nodes.forEach(node => {
        i++
        if (node.nr == myParam && hasParams) {
            nodeChange(i);
            hasParams = 0;
            return;
        }

        styleN = node.nr === unitNr1
            ? isMain ? (node.nr === unitNr ? "&#9751;&#xFE0E;" : "&#9750;&#xFE0E;") : (node.nr === unitNr ? "&#8857;&#xFE0E;" : "&#8858;&#xFE0E;")
            : (node.nr === unitNr ? "&#183;&#xFE0E;" : "");

        html4 += `
            <div class="menueItem">
                <div class="serverUnit" style="text-align: center;">${styleN}</div>
                <div id="${node.name}" class="nc" onclick="nodeChange(${i});iFr();">${node.name}<span class="numberUnit">${node.nr}</span>
                </div>
            </div>`;

        //sending to all nodes a command
        if (sensorName || allNodes) {
            const eventCmd = allNodes ? 'Long' : 'Event';
            const cmdUrl = node.nr === unitNr1 ? `${cmD}event,${sensorName}${eventCmd}` : `${cmD}SendTo,${node.nr},"event,${sensorName}${eventCmd}"`;
            getUrl(cmdUrl);
        }
    })
    i = 0
    document.getElementById('menueList').innerHTML = html4;
    if (hasParams) {
        let html = '<div class="sensorset clickables"><div  class="sensors" style="font-weight:bold;">can not find node # ' + myParam + '...</div></div>';
        document.getElementById('sensorList').innerHTML = html;
        hasParams = 0;
        setTimeout(fetchJson, 3000);
    }
    //else { if (!nIV) { setTimeout(fetchJson, 1000); console.log("getNodes", nIV); } }
}

//##############################################################################################################
//      CHANGE THE ADDRESS ACCORDING TO THE SELECTED NODE
//##############################################################################################################
function nodeChange(event) {
    const node = myJson2.nodes[event];

    if (node && unitNr !== node.nr) {
        document.getElementById("unitId").innerHTML = `contacting ${node.name}...`;
        cD = [];
        if (!isMain) runonce2 = true;
        firstRun = false;
        localEfc = false;
        noCors = false;
        selectionData = {};
        jStats = false;
        if (window.efc) {
            rmImg(true);
            if (window.configMode) exitConfig();
        }

        nNr = node.nr;
        nN = node.name;
        baseUrl = `http://${node.ip}`;
        nP = `${baseUrl}/tools`;
        nP2 = `${baseUrl}/devices`;
        jsonPath = `${baseUrl}/json`;
        history.replaceState(null, null, nNr === unitNr1 ? "?" : `?unit=${nNr}`);
        console.log("nodeChange", nNr, unitNr1)
        newFJ(1);
    }
    if (window.innerWidth < 450 && document.getElementById('sysInfo').offsetHeight === 0) {
        closeNav();
    }
}

//##############################################################################################################
//      RESIZE THE TEXT FOR "BIG VALUES"
//##############################################################################################################
function resizeText() {
    const isOverflown = ({ clientWidth, clientHeight, scrollWidth, scrollHeight }) => (scrollWidth > clientWidth) || (scrollHeight > clientHeight)
    const resizeText = ({ element, elements, minSize = 10, maxSize = 115, step = 1, unit = 'pt' }) => {
        (elements || [element]).forEach(el => {
            let i = minSize
            let overflow = false
            const parent = el.parentNode
            while (!overflow && i < maxSize) {
                el.style.fontSize = `${i}${unit}`
                overflow = isOverflown(parent)
                if (!overflow) i += step
            }
            el.style.fontSize = `${i - step - 1}${unit}`
            el.style.lineHeight = "0.75"
        })
    }
    resizeText({ elements: document.querySelectorAll('.valueBig'), step: 1 })
}

//##############################################################################################################
//      FULLSCREEN
//##############################################################################################################
function launchFs(element) {
    element.requestFullscreen();
}

//##############################################################################################################
//      OPENS THE IFRAME 
//##############################################################################################################
function splitOn(x) {
    const framie = document.getElementById('framie');
    if (framie.offsetWidth === 0) {
        iO = 1;
        iFr(x);
        framie.style.width = "100%";
    } else {
        iO = 0;
        framie.style.width = 0;
        framie.innerHTML = "";
    }
}

// either open the devices page or the page of a specific plugin (e.g. clock)
function iFr(x) {
    if (iO) {
        const src = x ? `${nP2}?index=${x}&page=1#tr_vcount` : nP2;
        document.getElementById('framie').innerHTML = `<iframe src="${src}"></iframe>`;
        closeNav();
    }
}


//##############################################################################################################
//      SCROLL TO THE TOP
//##############################################################################################################
function topF() { document.body.scrollTop = 0; document.documentElement.scrollTop = 0; }


//##############################################################################################################
//      LONGPRESS AND COOCKIE SECTION
//##############################################################################################################
const longPressN = () =>
    document.getElementById('mOpen').addEventListener('long-press', () =>
        !configMode ? window.location.href = nP : null
    );

function longPressS() {
    document.body.addEventListener('long-press', function (e) {
        e.preventDefault();
        const actions = {
            closeBtn: "Snd",
            //nOpen: "Sort",
            openSys: "Two",
            unitId: "Col"
        };
        if (actions[e.target.id]) {
            mC(actions[e.target.id]);
        }
    });
}

//make cockies
function mC(y) {
    const currentValue = (document.cookie.match(`(^|;)\\s*${y}\\s*=\\s*([^;]+)`)?.pop() || '') == 1;
    playSound(currentValue ? 500 : 900);
    document.cookie = `${y}=${currentValue ? 0 : 1}; expires=Fri, 31 Dec 9999 23:59:59 GMT; path=/; SameSite=Lax;`;
}

function longPressB() {
    setLongPressDelay(600)
    const longButtons = document.querySelectorAll(".clickables");
    longButtons.forEach(longButton => {
        longButton.addEventListener('long-press', async function (e) {
            e.preventDefault();
            const lBName = longButton.querySelector(".sensors");
            const lBNode = longButton.querySelector(".nodes");
            let url;

            if (lBNode) {
                getNodes(lBNode.textContent, "1");
            } else {
                const [utton2, nNr2] = (lBName.id).split("&");
                const gpioNr = (lBName.id).split(">")[1];

                if (nNr2) {
                    url = gpioNr && gpioNr.endsWith('L')
                        ? `${cmD}SendTo,${nNr2},"GPIOToggle,${gpioNr.split('L')[0]}"`
                        : `${cmD}SendTo,${nNr2},"event,${utton2}Long"`;
                } else {
                    url = unitNr === unitNr1
                        ? `${cmD}event,${lBName.id}Long`
                        : `${cmD}SendTo,${nNr},"event,${lBName.id}Long"`;
                }

                await getUrl(url);
                setTimeout(() => newFJ(2), 400);
            }

            playSound(1000);
            isittime = 0;
            iIV = setTimeout(blurInput, 600);
        });
    });
}

//##############################################################################################################
//      HELPER
//##############################################################################################################
// Returns an arrow for a value that changed: up or down, matching the direction of its last change.
// The first reading shows none, and the arrow goes away after TREND_HOLD ms without a change.
const TREND_HOLD = 600000;
function trendArrow(key, value) {
    const v = parseFloat(value);
    if (!isFinite(v)) return "";
    const now = Date.now();
    const t = trendMem[key];
    if (!t) {
        trendMem[key] = { v, d: 0, ts: now };
        return "";
    }
    if (v !== t.v) {
        t.d = v > t.v ? 1 : -1;
        t.v = v;
        t.ts = now;
    } else if (t.d && now - t.ts > TREND_HOLD) {
        t.d = 0;
    }
    if (!t.d) return "";
    return t.d > 0
        ? `<span class="trend up" title="rising">&#9650;&#xFE0E;</span>`
        : `<span class="trend down" title="falling">&#9660;&#xFE0E;</span>`;
}

// OpenTherm boiler values (ESPEasy plugin P179), by value name: label, kind (unit, "flag", "fault" or
// "hex") and decimals. The order here is the order in the tile.
const OT_VALUES = {
    online: ["Online", "flag"], flame: ["Flame", "flag"], flamereq: ["Flame req", "flag"],
    chactive: ["CH active", "flag"], dhwactive: ["DHW active", "flag"], fault: ["Fault", "fault"],
    tflow: ["Flow", "°C", 1], treturn: ["Return", "°C", 1], tset: ["CH set", "°C", 1], maxtset: ["CH max", "°C", 1],
    tdhw: ["DHW", "°C", 1], tdhwset: ["DHW set", "°C", 1], toutside: ["Outside", "°C", 1],
    modulation: ["Modulation", "%", 0], pressure: ["Pressure", "bar", 1], status: ["Status", "hex"]
};
const OT_ORDER = Object.keys(OT_VALUES);
function otSort(values) {
    const rank = item => {
        const i = OT_ORDER.indexOf(String(item.Name).toLowerCase());
        return i < 0 ? OT_ORDER.length : i;
    };
    return [...values].sort((a, b) => rank(a) - rank(b));
}
// Returns { label, text, unit, num (for trend and chart, NaN for none), flag, cls } or null for an unknown name.
function otFormat(name, value) {
    const d = OT_VALUES[String(name).toLowerCase()];
    if (!d) return null;
    const [label, kind, dec] = d;
    const flag = kind === "flag" || kind === "fault" || kind === "hex";
    const v = typeof value == "number" ? value : parseFloat(value);
    if (!isFinite(v)) return { label, text: "&ndash;", unit: "", num: NaN, flag, cls: "otOff" };
    if (kind === "flag") return { label, text: v ? "on" : "off", unit: "", num: v ? 1 : 0, flag, cls: v ? "otOn" : "otOff" };
    if (kind === "fault") return { label, text: v ? "FAULT" : "ok", unit: "", num: v ? 1 : 0, flag, cls: v ? "otAlert" : "otOff" };
    if (kind === "hex") return { label, text: "0x" + (v | 0).toString(16).toUpperCase().padStart(2, "0"), unit: "", num: NaN, flag, cls: "" };
    return { label, text: v.toFixed(dec), unit: kind, num: v, flag, cls: "" };
}

// History behind the numbers: one point per HIST_STEP ms (the latest reading replaces the
// current step's), HIST_MAX steps per value, kept in localStorage so a reload keeps the chart.
const HIST_STEP = 30000;
const HIST_MAX = 240; // 2 hours
function histLoad() {
    if (histMem) return;
    try { histMem = JSON.parse(localStorage.getItem("efcHist")) || {}; } catch (e) { histMem = {}; }
    if (typeof histMem !== "object" || Array.isArray(histMem)) histMem = {};
}
function histAdd(key, v) {
    if (!isFinite(v)) return null;
    histLoad();
    const step = Math.floor(Date.now() / HIST_STEP);
    let h = histMem[key];
    if (!Array.isArray(h)) h = histMem[key] = [];
    const last = h[h.length - 1];
    if (last && last[0] === step) last[1] = v;
    else h.push([step, v]);
    while (h.length && (h[0][0] <= step - HIST_MAX || h.length > HIST_MAX)) h.shift();
    return h;
}
function histSave() {
    const now = Date.now();
    if (!histMem || now - histSaved < HIST_STEP) return;
    histSaved = now;
    const oldest = Math.floor(now / HIST_STEP) - HIST_MAX;
    for (const k in histMem) {
        const h = histMem[k];
        if (!Array.isArray(h) || !h.length || h[h.length - 1][0] <= oldest) delete histMem[k];
    }
    try { localStorage.setItem("efcHist", JSON.stringify(histMem)); } catch (e) { }
}
// Area chart of a value's history as an inline SVG, stretched over the time it covers;
// a gap of more than two steps (page closed) breaks the line.
function histSvg(h) {
    if (!h || h.length < 2) return "";
    const t0 = h[0][0], span = h[h.length - 1][0] - t0;
    if (span <= 0) return "";
    let lo = Infinity, hi = -Infinity;
    for (const [, v] of h) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const range = hi - lo;
    const x = t => ((t - t0) / span * 100).toFixed(2);
    const y = v => (range ? 92 - (v - lo) / range * 80 : 60).toFixed(2);
    let area = "", line = "", seg = [];
    const flush = () => {
        if (seg.length > 1) {
            const pts = seg.map(([t, v]) => `${x(t)},${y(v)}`).join(" L");
            line += `M${pts}`;
            area += `M${x(seg[0][0])},100 L${pts} L${x(seg[seg.length - 1][0])},100Z`;
        }
        seg = [];
    };
    for (let i = 0; i < h.length; i++) {
        if (i && h[i][0] - h[i - 1][0] > 2) flush();
        seg.push(h[i]);
    }
    flush();
    if (!line) return "";
    return `<svg class="hist" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="histA" d="${area}"/><path class="histL" d="${line}" vector-effect="non-scaling-stroke"/></svg>`;
}

//##############################################################################################################
//      OPENTHERM CHART POP-UP
//##############################################################################################################
// Temperature lines: the hue is the circuit (--otN), the dash tells a setpoint or limit from the measured value.
const OT_LINES = {
    tflow: [1], tset: [1, "7 4"], maxtset: [1, "1.5 5"], treturn: [2],
    tdhw: [3], tdhwset: [3, "7 4"], toutside: [4]
};
// Other names in use for the plugin's values; they keep their own label.
const OT_ALIAS = { tboiler: "tflow", tout: "toutside", ch: "flamereq" };
// One value for the pop-up, with its history (kept while the boiler doesn't report it, "-" in /json).
// A name that isn't known is sorted by what it looks like: a temperature by its unit or a leading T,
// an on/off state when it has only ever been 0 or 1.
function otItem(name, uom, dec, key, v) {
    histLoad();
    const oldest = Math.floor(Date.now() / HIST_STEP) - HIST_MAX;
    const h = (histAdd(key, v) || histMem[key] || []).filter(e => e[0] > oldest);
    const own = String(name).toLowerCase(), id = OT_ALIAS[own] || own, d = OT_VALUES[id];
    const kind = d ? d[1]
        : /°C/.test(uom) || /^t/.test(id) ? "°C"
            : h.length && h.every(e => e[1] === 0 || e[1] === 1) ? "flag" : uom || "";
    return { id, label: OT_VALUES[own] ? d[0] : changeNN(String(name)), kind, dec, h };
}
// The reading at a history step (the last one at most two steps older), or NaN.
function otAt(item, step) {
    for (let i = item.h.length - 1; i >= 0; i--) {
        const [t, v] = item.h[i];
        if (t <= step) return step - t > 2 ? NaN : v;
    }
    return NaN;
}
function otText(item, v) {
    if (!isFinite(v)) return "–";
    const f = otFormat(item.id, v);
    if (f) return f.text + (f.unit ? " " + f.unit : "");
    if (item.kind === "flag") return v ? "on" : "off";
    return v.toFixed(item.dec > 9 ? 1 : item.dec ?? 1) + (item.kind ? " " + item.kind : "");
}
const otEsc = s => String(s).replace(/[&<>"]/g, m => `&#${m.charCodeAt(0)};`);
const otClock = step => new Date(step * HIST_STEP).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function otOpen() {
    if (window.configMode) return;
    let d = document.getElementById("otPop");
    if (!d) {
        d = document.createElement("dialog");
        d.id = "otPop";
        d.tabIndex = -1;
        d.setAttribute("aria-label", "OpenTherm history");
        d.innerHTML = `<div class="otHead"><b>OpenTherm</b><button class="otTime" title="Back to live values"></button><button class="otX" aria-label="Close">&times;&#xFE0E;</button></div><div class="otChips"></div><div class="otPlot"></div>`;
        document.body.appendChild(d);
        d.addEventListener("click", e => {
            const chip = e.target.closest(".otChip");
            if (e.target === d || e.target.closest(".otX")) return d.close();
            if (chip) otHide[chip.dataset.id] = !otHide[chip.dataset.id];
            else if (e.target.closest(".otTime")) otCur = null;
            else return;
            otDraw();
        });
        const plot = d.querySelector(".otPlot");
        const point = e => {
            if (!otGeo) return;
            const { t0, t1, L, w } = otGeo;
            const x = (e.clientX - plot.getBoundingClientRect().left - L) / w;
            otCur = Math.round(t0 + Math.min(1, Math.max(0, x)) * (t1 - t0));
            otDraw();
        };
        plot.addEventListener("pointerdown", point);
        plot.addEventListener("pointermove", point);
        // a mouse leaving the chart goes back to live; after a touch the cursor stays so it can be read
        plot.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") { otCur = null; otDraw(); } });
        d.addEventListener("keydown", e => {
            const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
            if (!step || !otGeo) return;
            otCur = Math.min(otGeo.t1, Math.max(otGeo.t0, (otCur ?? otGeo.t1) + step));
            otDraw();
        });
        // keep the page's swipe and edge gestures from opening the side menu behind the pop-up
        for (const type of ["touchstart", "touchend", "mousemove"]) d.addEventListener(type, e => e.stopPropagation());
        window.addEventListener("resize", otDraw);
    }
    otCur = null;
    d.showModal();
    d.focus();
    otDraw();
}

// Draws the pop-up: temperatures, one panel per other number, and a lane per on/off state, on one time axis.
// Called on every refresh; does nothing while the pop-up is closed.
function otDraw() {
    const d = document.getElementById("otPop");
    if (!d?.open) return;
    if (!otItems.length) return d.close(); // another unit was chosen, or the task is gone
    const now = Math.floor(Date.now() / HIST_STEP);
    const plot = d.querySelector(".otPlot"), chips = d.querySelector(".otChips");
    const rank = i => (OT_ORDER.indexOf(i.id) + 1) || 99;
    otItems.sort((a, b) => rank(a) - rank(b)); // renamed values go where the original would be
    const temps = otItems.filter(i => i.kind === "°C");
    const flags = otItems.filter(i => i.kind === "flag" || i.kind === "fault");
    const hexes = otItems.filter(i => i.kind === "hex");
    const nums = otItems.filter(i => ![...temps, ...flags, ...hexes].includes(i));
    const drawn = nums.filter(i => i.h.length).length; // a value without any reading only gets its title

    // time range: everything recorded, but at least 10 minutes
    const t1 = now, t0 = Math.min(t1 - 20, ...otItems.filter(i => i.h.length).map(i => i.h[0][0]));
    if (otCur !== null && otCur < t0) otCur = t0;
    const at = otCur ?? now;
    const mins = Math.round((t1 - t0) / 2);
    d.querySelector(".otTime").textContent = otCur === null
        ? `last ${mins < 60 ? "" : Math.floor(mins / 60) + " h "}${mins % 60 ? mins % 60 + " min" : ""}` : `${otClock(at)} · back to live`;

    // legend: built once per set of values, then only updated, so a refresh never eats a click
    const style = i => OT_LINES[i.id] || [0, "3 3"];
    const legend = [...temps, ...hexes], sig = legend.map(i => i.id).join();
    if (chips.dataset.sig !== sig) {
        chips.dataset.sig = sig;
        chips.innerHTML = legend.map(i => {
            const [hue, dash] = style(i);
            return i.kind === "hex" ? `<span class="otHex">${otEsc(i.label)} <b></b></span>`
                : `<button class="otChip" data-id="${otEsc(i.id)}"><svg width="22" height="8"><path d="M1,4H21" class="otL ot${hue}"${dash ? ` stroke-dasharray="${dash}"` : ""}/></svg>${otEsc(i.label)} <b></b></button>`;
        }).join("");
    }
    legend.forEach((i, n) => {
        const el = chips.children[n];
        el.querySelector("b").textContent = otText(i, otAt(i, at));
        if (i.kind !== "hex") el.setAttribute("aria-pressed", !otHide[i.id]);
    });

    // sizes
    const W = plot.clientWidth, small = W < 560;
    const L = small ? 70 : 92, R = small ? 56 : 64, w = W - L - R;
    if (w < 40) return;
    const lane = small ? 20 : 24, axis = 22, title = 20, gap = 12;
    const lanes = flags.length * lane;
    const minT = 150, minN = 46;
    const fixed = axis + lanes + gap + nums.length * title + drawn * gap + 8;
    const H = Math.max(plot.clientHeight, fixed + (temps.length ? minT : 0) + drawn * minN);
    const free = H - fixed;
    const nH = temps.length ? Math.max(minN, Math.min(free * .17, 130)) : drawn ? free / drawn : 0;
    const tH = temps.length ? free - nH * drawn : 0;
    otGeo = { t0, t1, L, w };
    const X = t => L + (t - t0) / (t1 - t0) * w;
    const f1 = n => n.toFixed(1);

    let out = "", dots = "", y = 8;
    // vertical grid and time labels
    const minStep = [1, 2, 5, 10, 15, 30, 60].find(m => m * 2 / (t1 - t0) * w >= (small ? 58 : 84)) || 120;
    for (let t = Math.ceil(t0 / 2 / minStep) * minStep * 2; t <= t1; t += minStep * 2) {
        out += `<path class="otG" d="M${f1(X(t))},8V${H - axis}"/><text x="${f1(X(t))}" y="${H - 6}" text-anchor="middle">${otClock(t)}</text>`;
    }

    // one panel of lines with its own value scale
    const panel = (items, h, range) => {
        const vals = items.flatMap(i => i.h.map(e => e[1]));
        let [lo, hi] = range || (vals.length ? [Math.min(...vals), Math.max(...vals)] : [0, 1]);
        const least = items[0]?.kind === "°C" ? 4 : range ? 0 : .5;
        if (hi - lo < least) { const mid = (hi + lo) / 2; lo = mid - least / 2; hi = mid + least / 2; }
        const want = Math.max(1, Math.floor(h / 40)), raw = (hi - lo) / want, mag = 10 ** Math.floor(Math.log10(raw));
        const step = [1, 2, 5, 10].find(m => m * mag >= raw * .999) * mag;
        lo = Math.floor(lo / step + 1e-6) * step;
        hi = Math.ceil(hi / step - 1e-6) * step;
        const Y = v => y + h - (v - lo) / (hi - lo) * h;
        for (let k = 0; k <= Math.round((hi - lo) / step); k++) {
            const v = lo + k * step;
            out += `<path class="otG" d="M${L},${f1(Y(v))}H${L + w}"/><text x="${L - 6}" y="${f1(Y(v) + 3)}" text-anchor="end">${+v.toFixed(2)}${items[0]?.kind === "°C" ? "°" : ""}</text>`;
        }
        const ends = [];
        for (const i of items) {
            const [hue, dash] = i.kind === "°C" ? style(i) : [0];
            let line = "", area = "", seg = [];
            const flush = () => {
                if (!seg.length) return;
                const pts = seg.map(([t, v]) => `${f1(X(t))},${f1(Y(v))}`).join("L");
                line += `M${pts}h0`;
                area += `M${f1(X(seg[0][0]))},${f1(y + h)}L${pts}V${f1(y + h)}Z`;
                seg = [];
            };
            i.h.forEach((e, n) => { if (n && e[0] - i.h[n - 1][0] > 2) flush(); seg.push(e); });
            flush();
            if (i.kind !== "°C") out += `<path class="otA" d="${area}"/>`;
            out += `<path class="otL ot${hue}"${dash ? ` stroke-dasharray="${dash}"` : ""} d="${line}"/>`;
            const v = otAt(i, at), last = i.h[i.h.length - 1];
            if (otCur !== null && isFinite(v)) dots += `<circle class="otD ot${hue}" cx="${f1(X(at))}" cy="${f1(Y(v))}" r="4"/>`;
            if (i.kind === "°C" && last) ends.push([Y(last[1]), i.label]);
        }
        // names at the line ends, pushed apart where lines end close together
        ends.sort((a, b) => a[0] - b[0]);
        ends.forEach((e, n) => { if (n) e[0] = Math.max(e[0], ends[n - 1][0] + 12); });
        for (let n = ends.length - 1, max = y + h; n >= 0; n--, max -= 12) ends[n][0] = Math.min(ends[n][0], max);
        for (const [ey, label] of ends) out += `<text x="${L + w + 6}" y="${f1(ey + 3)}">${otEsc(label)}</text>`;
        y += h + gap;
    };
    if (temps.length) panel(temps.filter(i => !otHide[i.id]), tH);
    for (const i of nums) {
        out += `<text class="otN" x="${L}" y="${y + 11}">${otEsc(i.label)} <tspan>${i.h.length ? otEsc(otText(i, otAt(i, at))) : "no data"}</tspan></text>`;
        y += title;
        if (i.h.length) panel([i], nH, i.kind === "%" ? [0, 100] : null);
    }
    for (const i of flags) {
        const v = otAt(i, at), bar = lane - 8;
        let on = "", known = "";
        i.h.forEach(([t, val], n) => {
            const next = i.h[n + 1]?.[0], end = next && next - t <= 2 ? next : Math.min(t + 1, t1);
            const r = `M${f1(X(t))},${y + 4}H${f1(X(end))}v${bar}H${f1(X(t))}Z`;
            known += r;
            if (val) on += r;
        });
        out += `<path class="otOffBar" d="${known}"/><path class="${i.kind === "fault" ? "otBad" : "otOnBar"}" d="${on}"/>`
            + `<text x="${L - 6}" y="${y + lane / 2 + 3}" text-anchor="end">${otEsc(i.label)}</text>`
            + `<text class="otV" x="${L + w + 6}" y="${y + lane / 2 + 3}">${otText(i, v)}</text>`;
        y += lane;
    }
    if (otCur !== null) out += `<path class="otC" d="M${f1(X(at))},8V${H - axis}"/>${dots}`;
    const top = plot.scrollTop;
    plot.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="OpenTherm history">${out}</svg>`
        + (otItems.some(i => i.h.length > 1) ? "" : `<div class="otNote">Collecting history: one point every 30 seconds while this page is open</div>`);
    plot.scrollTop = top;
}

function minutesToDhm(min) {
    const f = (v, u) => v ? `${v} ${u}${v - 1 ? 's' : ''} ` : '';
    return f((min / 1440) | 0, 'day') + f((min % 1440 / 60) | 0, 'hour') + f(min % 60, 'minute');
}

function playSound(freQ) {
    if (freQ === 500) {
        receiveNote("R");
    } else if (freQ >= 900 && freQ <= 1000) {
        receiveNote("Y");
    } else if (freQ > 1000) {
        receiveNote("G");
    } if ((document.cookie.includes("Snd=1") || freQ < 1000) && (isittime || freQ !== 3000)) {
        //c = new AudioContext()
        o = c.createOscillator()
        g = c.createGain()
        frequency = freQ
        o.frequency.value = frequency
        o.type = "sawtooth"
        o.connect(g)
        g.connect(c.destination)
        g.gain.setValueAtTime(0.05, 0)
        o.start(0)
        g.gain.exponentialRampToValueAtTime(0.00001, c.currentTime + 0.01)
        o.stop(c.currentTime + 0.01)
    }
}
//timeout fetch requests
async function getUrl(url, options = {}) {
    if (!window.configMode || url.includes("/json")) {
        const controller = options.controller || new AbortController();
        const signal = controller.signal;
        let isTimeout = false;

        // Use longer timeout for JSON URLs
        const timeoutDuration = url.includes("/json") || url.includes("json.gz") ? 5500 : 1800;

        setTimeout(() => {
            if (!signal.aborted) {
                isTimeout = true;
                controller.abort();
            }
        }, timeoutDuration);

        try {
            let response = await fetch(url, { ...options, signal });
            return response;
        } catch (error) {
            if (error.name !== "AbortError" || isTimeout) {
                receiveNote("R");
            }
            return null;
        }
    }

}

async function getEfcData(g = false) {
    if (localEfc) g = true;
    runonce2 = false;
    let i = 0;

    while (i < 1) {
        let response
        if (!g) {
            response = await getUrl(`/main_efc.json.gz`);
            if (response?.ok) {
                efcArray = await response.json();
                console.log("Data from main_efc.json:", efcArray);
                isittime = true;
                isMain = true;
                return efcArray;
            }
        }

        response = await getUrl(`${baseUrl}/efc.json.gz`);
        console.log(response)
        if ((response == null || response.status == 404) && g) noCors = true; // probably no local efc.json or CORS disabled, next time we skip this fetch 
        if (response?.ok) {
            const text = await response.text();
            if (text.length === 1) return; // empty file, nothing to do

            selectionData = JSON.parse(text);
            if (selectionData.unit && isMain) localEfc = true;

            console.log("Data from efc.json:", selectionData, "localEfc:", localEfc);
            isittime = true;
            return selectionData;
        }

        i++;
        console.log("Both fetches failed, retrying...");
        await new Promise(res => setTimeout(res, 500));
    }

    isittime = true;
    localEfc = false;
    console.error("Failed to load EFC data after retries");
}

async function getEfcUnitData(unitName) {
    if (localEfc === true) return;

    //either we find the data in the main config array or we load the local efc.json
    const found = efcArray?.find(entry => entry.unit === unitName);
    selectionData = structuredClone(found ?? { unit: unitName });

    if (selectionData.unit && Object.keys(selectionData).length === 1 && !noCors) {
        console.log("----------------get local data")
        await getEfcData(true);
    }
}

document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
        console.log("visible");
        nTh = 0;
        runonce2 = true;
        newFJ();
    } else {
        //console.log("invisible");
        clearTimeout(fJ);
    }
});

function newFJ(vFj) {
    fetchAbort?.abort();
    clearTimeout(fJ);
    isFetching = false;
    fetchJson(vFj);
    fJ = setInterval(fetchJson, durationF);
}

function receiveNote(S) {
    const colors = {
        G: "rgb(0, 255, 0)",
        Y: "rgb(255, 251, 0)",
        R: "rgb(255, 0, 0)",
        N: "none",
    };

    const box = "inset 0px 11px 17px -11px ";
    const receiveNoteEl = document.getElementById("unitId");
    receiveNoteEl.style.boxShadow = S === 0 || S === "N" ? colors.N : box + colors[S];
    if (S) setTimeout(() => receiveNote(0), 300);
}


//----------------------------------------------------------------------------------------------------------------


// // listen to system theme changes
function rgbToHex(r) {
    const m = r.match(/\d+/g);
    return m ? "#" + m.slice(0, 3).map(x => (+x).toString(16).padStart(2, "0")).join("") : "#000";
}

const meta = document.querySelector('meta[name="theme-color"]') ||
    Object.assign(document.head.appendChild(document.createElement("meta")), { name: "theme-color" });

const link = document.head.appendChild(
    Object.assign(document.createElement("link"), { rel: "manifest" })
);

function update() {
    // Update <meta name="theme-color"> based on <body> background
    const c = rgbToHex(getComputedStyle(document.body).backgroundColor);
    meta.content = c;

    // Get favicon SVG from <head>
    const iconLink = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
    const svgDataUrl = iconLink?.href || "";

    if (svgDataUrl.startsWith("data:image/svg+xml")) {
        // Build manifest dynamically using favicon SVG as icon
        const manifest = {
            icons: [
                {
                    src: svgDataUrl,
                    sizes: "any",
                    type: "image/svg+xml"
                }
            ],
        };

        // Update <link rel="manifest">
        link.href = URL.createObjectURL(
            new Blob([JSON.stringify(manifest)], { type: "application/json" })
        );
    }
}

document.addEventListener("DOMContentLoaded", update);
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", update);

// ----------------------------------------------------------------------------------------------------------------

// True only when this dashboard is open inside the dashboard's own side frame
// (e.g. index.htm.gz opened from ESPEasy's menu there); fetchJson then shows /tools instead.
// Any other iframe, such as a wrapper page or a home-automation panel, shows the dashboard.
let inIframe = false;
try {
    inIframe = window.self !== window.top && !!window.parent.document.getElementById('framie');
} catch (e) {
    // Cross-origin parent: it can't be the dashboard, so show it
}



//longpress custom.js
!function (e, n) { "use strict"; let t = null; const o = 10, a = 10; let i = { x: 0, y: 0 }, s = 1e3; const c = "ontouchstart" in e || navigator.maxTouchPoints > 0 || navigator.msMaxTouchPoints > 0, r = "PointerEvent" in e || e.navigator && "msPointerEnabled" in e.navigator ? { down: "pointerdown", up: "pointerup", move: "pointermove", leave: "pointerleave" } : c ? { down: "touchstart", up: "touchend", move: "touchmove", leave: "touchleave" } : { down: "mousedown", up: "mouseup", move: "mousemove", leave: "mouseleave" }; function u(e) { v(); const t = l(e), o = new CustomEvent("long-press", { bubbles: !0, cancelable: !0, detail: (a = t, { clientX: a.clientX, clientY: a.clientY, offsetX: a.offsetX, offsetY: a.offsetY, pageX: a.pageX, pageY: a.pageY, screenX: a.screenX, screenY: a.screenY }) }); var a; this.dispatchEvent(o) || n.addEventListener("click", m, !0) } function l(e) { return e.changedTouches ? e.changedTouches[0] : e } function d(e, n = s) { v(); const o = e.target; t = setTimeout((() => u.call(o, e)), n) } function v() { t && (clearTimeout(t), t = null) } function m(e) { n.removeEventListener("click", m, !0), e.preventDefault(), e.stopImmediatePropagation() } n.addEventListener(r.down, (function (e) { const n = l(e); i = { x: n.clientX, y: n.clientY }, d(e) }), !0), n.addEventListener(r.move, (function (e) { const n = l(e); (Math.abs(i.x - n.clientX) > o || Math.abs(i.y - n.clientY) > a) && v() }), !0), n.addEventListener(r.up, v, !0), n.addEventListener(r.leave, v, !0), n.addEventListener("wheel", v, !0), n.addEventListener("scroll", v, !0), navigator.userAgent.toLowerCase().includes("android") || n.addEventListener("contextmenu", v, !0), e.setLongPressDelay = function (e) { s = e } }(window, document);