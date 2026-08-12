import { useEffect, useMemo, useState } from "react";

import DeckGL from "@deck.gl/react";

import {
  GeoJsonLayer,
  TextLayer,
} from "@deck.gl/layers";

import {
  AmbientLight,
  DirectionalLight,
  LightingEffect,
} from "@deck.gl/core";

import Map, {
  NavigationControl,
  ScaleControl,
} from "react-map-gl/mapbox";

import Papa from "papaparse";

import "mapbox-gl/dist/mapbox-gl.css";


// ============================================================
// MAPBOX TOKEN
// ============================================================

const MAPBOX_TOKEN =
  import.meta.env.VITE_MAPBOX_TOKEN;


// ============================================================
// VIEW STATES
// ============================================================

// Completely flat 2D
const VIEW_2D = {
  longitude: 90.4125,
  latitude: 23.685,
  zoom: 6.1,
  pitch: 0,
  bearing: 0,
};


// RayShader-inspired 3D
const VIEW_3D = {
  longitude: 90.4125,
  latitude: 23.685,
  zoom: 6.0,
  pitch: 52,
  bearing: -8,
};


// ============================================================
// BASEMAPS
// ============================================================

const MAP_STYLES = {

  satellite:
    "mapbox://styles/mapbox/satellite-streets-v12",

  streets:
    "mapbox://styles/mapbox/streets-v12",

  dark:
    "mapbox://styles/mapbox/dark-v11",

};


// ============================================================
// 3D HEIGHT
// ============================================================

// Increase this for taller mountains.
// Decrease it if the map becomes too extreme.

const MAX_ELEVATION = 55000;


// ============================================================
// LIGHTING
// ============================================================

const ambientLight =
  new AmbientLight(
    "ambient-light",
    {
      color: [255, 245, 220],
      intensity: 1.2,
    }
  );


const directionalLight =
  new DirectionalLight(
    "directional-light",
    {
      color: [255, 220, 170],
      intensity: 4,

      // Light coming from upper-left/front
      direction: [
        -3,
        -4,
        -5,
      ],
    }
  );


const lightingEffect =
  new LightingEffect({
    ambientLight,
    directionalLight,
  });


// ============================================================
// APP
// ============================================================

function App() {

  // ----------------------------------------------------------
  // DATA
  // ----------------------------------------------------------

  const [geojson, setGeojson] =
    useState(null);

  const [populationData, setPopulationData] =
    useState([]);


  // ----------------------------------------------------------
  // MAP STYLE
  // ----------------------------------------------------------

  const [basemap, setBasemap] =
    useState("satellite");


  // ----------------------------------------------------------
  // VISUALIZATION MODE
  // ----------------------------------------------------------

  const [visualMode, setVisualMode] =
    useState("population3d");


  // ----------------------------------------------------------
  // CURRENT VIEW
  // ----------------------------------------------------------

  const [viewState, setViewState] =
    useState(VIEW_3D);


  // ----------------------------------------------------------
  // HOVER
  // ----------------------------------------------------------

  const [hoverInfo, setHoverInfo] =
    useState(null);


  // ----------------------------------------------------------
  // SELECTED DISTRICT
  // ----------------------------------------------------------

  const [selectedDistrict, setSelectedDistrict] =
    useState(null);


  // ----------------------------------------------------------
  // ERROR
  // ----------------------------------------------------------

  const [error, setError] =
    useState(null);


  // ==========================================================
  // LOAD GEOJSON
  // ==========================================================

  useEffect(() => {

    fetch("/Districts.geojson")

      .then((response) => {

        if (!response.ok) {

          throw new Error(
            `Could not load Districts.geojson (${response.status})`
          );

        }

        return response.json();

      })

      .then((data) => {

        console.log(
          "GeoJSON loaded:",
          data.features.length,
          "districts"
        );

        setGeojson(data);

      })

      .catch((err) => {

        console.error(err);

        setError(err.message);

      });

  }, []);


  // ==========================================================
  // LOAD POPULATION CSV
  // ==========================================================

  useEffect(() => {

    Papa.parse(
      "/population 64.csv",
      {

        download: true,

        header: true,

        skipEmptyLines: true,

        complete: (results) => {

          console.log(
            "Population data loaded:",
            results.data.length
          );

          setPopulationData(
            results.data
          );

        },

        error: (err) => {

          console.error(err);

          setError(
            "Could not load population 64.csv"
          );

        },

      }
    );

  }, []);


  // ==========================================================
  // POPULATION LOOKUP
  // ==========================================================

  const populationLookup =
    useMemo(() => {

      const lookup = {};


      populationData.forEach(
        (row) => {

          const district =
            String(
              row.District || ""
            )
              .trim()
              .toLowerCase();


          if (!district) {
            return;
          }


          const population =
            Number(
              String(
                row.Population_Total ||
                "0"
              )
                .replace(/,/g, "")
            );


          const households =
            Number(
              String(
                row.Household_Total ||
                "0"
              )
                .replace(/,/g, "")
            );


          lookup[district] = {

            population,

            households,

            division:
              row.Division || "",

            districtGeocode:
              row.District_Geocode ||
              "",

            divisionGeocode:
              row.Division_Geocode ||
              "",

            raw:
              row,

          };

        }
      );


      return lookup;

    }, [
      populationData,
    ]);


  // ==========================================================
  // ENRICH GEOJSON
  // ==========================================================

  const enrichedGeoJSON =
    useMemo(() => {

      if (!geojson) {
        return null;
      }


      return {

        ...geojson,

        features:
          geojson.features.map(
            (feature) => {

              const districtName =
                String(
                  feature.properties
                    ?.adm2_name || ""
                )
                  .trim()
                  .toLowerCase();


              const population =
                populationLookup[
                  districtName
                ];


              const totalPopulation =
                population?.population ??
                null;


              const area =
                Number(
                  feature.properties
                    ?.area_sqkm || 0
                );


              let density = null;


              if (
                totalPopulation !== null &&
                area > 0
              ) {

                density =
                  totalPopulation /
                  area;

              }


              return {

                ...feature,

                properties: {

                  ...feature.properties,

                  population_total:
                    totalPopulation,

                  household_total:
                    population?.households ??
                    null,

                  csv_division:
                    population?.division ??
                    null,

                  district_geocode:
                    population?.districtGeocode ??
                    null,

                  division_geocode:
                    population?.divisionGeocode ??
                    null,

                  population_density:
                    density,

                  population_csv:
                    population?.raw ??
                    null,

                },

              };

            }
          ),

      };

    }, [
      geojson,
      populationLookup,
    ]);


  // ==========================================================
  // MAXIMUM DENSITY
  // ==========================================================

  const maxDensity =
    useMemo(() => {

      if (!enrichedGeoJSON) {
        return 1;
      }


      const values =
        enrichedGeoJSON.features

          .map(
            (feature) =>
              Number(
                feature.properties
                  ?.population_density ||
                0
              )
          )

          .filter(
            (value) =>
              Number.isFinite(value) &&
              value > 0
          );


      if (!values.length) {
        return 1;
      }


      return Math.max(
        ...values
      );

    }, [
      enrichedGeoJSON,
    ]);


  // ==========================================================
  // POPULATION RANGE
  // ==========================================================

  const populationRange =
    useMemo(() => {

      if (!enrichedGeoJSON) {

        return {
          min: 0,
          max: 1,
        };

      }


      const values =
        enrichedGeoJSON.features

          .map(
            (feature) =>
              Number(
                feature.properties
                  ?.population_total ||
                0
              )
          )

          .filter(
            (value) =>
              Number.isFinite(value) &&
              value > 0
          );


      if (!values.length) {

        return {
          min: 0,
          max: 1,
        };

      }


      return {

        min:
          Math.min(
            ...values
          ),

        max:
          Math.max(
            ...values
          ),

      };

    }, [
      enrichedGeoJSON,
    ]);


  // ==========================================================
  // RAYSHADER-INSPIRED COLOR
  // ==========================================================
  //
  // Low population:
  //   deep green
  //
  // Medium:
  //   olive / yellow
  //
  // High:
  //   orange
  //
  // Very high:
  //   dark red
  //
  // This creates an earthy terrain-like appearance.
  // ==========================================================

  function getRayShaderColor(
    population
  ) {

    const {
      min,
      max,
    } = populationRange;


    if (
      !population ||
      max <= min
    ) {

      return [
        95,
        110,
        75,
        245,
      ];

    }


    // Logarithmic normalization.
    //
    // This is important because population
    // varies enormously between districts.

    const normalized =
      Math.log(
        population - min + 1
      ) /
      Math.log(
        max - min + 1
      );


    const t =
      Math.max(
        0,
        Math.min(
          1,
          normalized
        )
      );


    // ----------------------------------------------
    // GREEN
    // ----------------------------------------------

    if (t < 0.25) {

      const p =
        t / 0.25;


      return [

        Math.round(
          45 + p * 45
        ),

        Math.round(
          85 + p * 40
        ),

        Math.round(
          55 - p * 15
        ),

        245,

      ];

    }


    // ----------------------------------------------
    // OLIVE / YELLOW
    // ----------------------------------------------

    if (t < 0.5) {

      const p =
        (t - 0.25) /
        0.25;


      return [

        Math.round(
          90 + p * 100
        ),

        Math.round(
          125 + p * 30
        ),

        Math.round(
          40 - p * 15
        ),

        245,

      ];

    }


    // ----------------------------------------------
    // ORANGE
    // ----------------------------------------------

    if (t < 0.75) {

      const p =
        (t - 0.5) /
        0.25;


      return [

        Math.round(
          190 + p * 35
        ),

        Math.round(
          155 - p * 55
        ),

        Math.round(
          25 - p * 5
        ),

        245,

      ];

    }


    // ----------------------------------------------
    // DARK RED
    // ----------------------------------------------

    const p =
      (t - 0.75) /
      0.25;


    return [

      Math.round(
        225 - p * 75
      ),

      Math.round(
        100 - p * 65
      ),

      Math.round(
        20 - p * 5
      ),

      250,

    ];

  }


  // ==========================================================
  // 3D ELEVATION
  // ==========================================================

  function getDistrictElevation(
    feature
  ) {

    const density =
      Number(
        feature.properties
          ?.population_density ||
        0
      );


    if (
      !density ||
      density <= 0
    ) {

      return 0;

    }


    // Normalize density.

    const normalized =
      Math.log(
        density + 1
      ) /
      Math.log(
        maxDensity + 1
      );


    // Square-root curve keeps smaller
    // districts visible while allowing
    // dense districts to rise dramatically.

    const curved =
      Math.pow(
        normalized,
        0.72
      );


    return (
      curved *
      MAX_ELEVATION
    );

  }


  // ==========================================================
  // CHANGE MODE
  // ==========================================================

  function changeVisualMode(
    mode
  ) {

    setVisualMode(
      mode
    );


    // -----------------------------------------------
    // TRUE FLAT 2D
    // -----------------------------------------------

    if (
      mode ===
      "population2d"
    ) {

      setViewState(
        (current) => ({

          ...current,

          pitch:
            0,

          bearing:
            0,

          zoom:
            Math.max(
              current.zoom,
              5.8
            ),

        })
      );

      return;

    }


    // -----------------------------------------------
    // BOUNDARIES
    // -----------------------------------------------

    if (
      mode ===
      "boundaries"
    ) {

      setViewState(
        (current) => ({

          ...current,

          pitch:
            0,

          bearing:
            0,

        })
      );

      return;

    }


    // -----------------------------------------------
    // 3D RAYSHADER STYLE
    // -----------------------------------------------

    if (
      mode ===
      "population3d"
    ) {

      setViewState(
        (current) => ({

          ...current,

          pitch:
            52,

          bearing:
            -8,

          zoom:
            Math.max(
              current.zoom,
              5.8
            ),

        })
      );

    }

  }


  // ==========================================================
  // DISTRICT LAYER
  // ==========================================================

  const districtLayer =
    useMemo(() => {

      if (!enrichedGeoJSON) {
        return null;
      }


      const is3D =
        visualMode ===
        "population3d";


      const isBoundaries =
        visualMode ===
        "boundaries";


      return new GeoJsonLayer({

        id:
          "bangladesh-districts",


        data:
          enrichedGeoJSON,


        // ==================================================
        // FILL
        // ==================================================

        filled:
          true,


        getFillColor:
          (feature) => {

            // ---------------------------------------------
            // BOUNDARIES ONLY
            // ---------------------------------------------

            if (isBoundaries) {

              return [
                0,
                0,
                0,
                0,
              ];

            }


            // ---------------------------------------------
            // 3D
            // ---------------------------------------------

            if (is3D) {

              return getRayShaderColor(
                feature.properties
                  ?.population_total
              );

            }


            // ---------------------------------------------
            // CLEAN 2D
            // ---------------------------------------------

            return get2DColor(
              feature.properties
                ?.population_total,
              populationRange
            );

          },


        // ==================================================
        // EXTRUSION
        // ==================================================

        extruded:
          is3D,


        getElevation:
          (feature) =>
            is3D
              ? getDistrictElevation(
                  feature
                )
              : 0,


        // ==================================================
        // MATERIAL
        // ==================================================

        material:
          is3D
            ? {

                ambient:
                  0.28,

                diffuse:
                  0.78,

                shininess:
                  20,

                specularColor:
                  [
                    255,
                    235,
                    190,
                  ],

              }
            : false,


        // ==================================================
        // BOUNDARIES
        // ==================================================

        stroked:
          true,


        getLineColor:
          (feature) => {

            if (
              selectedDistrict ===
              feature
            ) {

              return [
                255,
                220,
                50,
                255,
              ];

            }


            // Very clean boundary in 2D

            if (
              visualMode ===
              "population2d"
            ) {

              return [
                255,
                255,
                255,
                220,
              ];

            }


            // RayShader style 3D boundary

            if (is3D) {

              return [
                45,
                35,
                20,
                210,
              ];

            }


            return [
              255,
              255,
              255,
              220,
            ];

          },


        getLineWidth:
          is3D
            ? 1
            : 1.5,


        lineWidthMinPixels:
          1,


        lineWidthMaxPixels:
          4,


        // ==================================================
        // INTERACTION
        // ==================================================

        pickable:
          true,


        autoHighlight:
          true,


        highlightColor:
          [
            255,
            220,
            60,
            90,
          ],


        // ==================================================
        // TRANSITIONS
        // ==================================================

        transitions: {

          getFillColor: {
            duration:
              800,
          },

          getElevation: {
            duration:
              1200,
          },

          getLineColor: {
            duration:
              400,
          },

        },


        // ==================================================
        // HOVER
        // ==================================================

        onHover:
          (info) => {

            if (info.object) {

              setHoverInfo({

                x:
                  info.x,

                y:
                  info.y,

                object:
                  info.object,

              });

            }
            else {

              setHoverInfo(
                null
              );

            }

          },


        // ==================================================
        // CLICK
        // ==================================================

        onClick:
          (info) => {

            if (
              info.object
            ) {

              setSelectedDistrict(
                info.object
              );

              setHoverInfo(
                null
              );

            }

          },

      });

    }, [
      enrichedGeoJSON,
      visualMode,
      maxDensity,
      populationRange,
      selectedDistrict,
    ]);


  // ==========================================================
  // LABELS
  // ==========================================================
  //
  // IMPORTANT:
  //
  // NO LABELS IN 2D.
  //
  // NO LABELS IN BOUNDARIES MODE.
  //
  // LABELS ONLY IN 3D.
  // ==========================================================

  const labelLayer =
    useMemo(() => {

      if (
        !enrichedGeoJSON ||
        visualMode !==
          "population3d"
      ) {

        return null;

      }


      return new TextLayer({

        id:
          "district-labels-3d",


        data:
          enrichedGeoJSON.features,


        getPosition:
          (feature) => {

            const longitude =
              Number(
                feature.properties
                  ?.center_lon
              );


            const latitude =
              Number(
                feature.properties
                  ?.center_lat
              );


            return [

              longitude || 90.4,

              latitude || 23.7,

            ];

          },


        getText:
          (feature) =>
            feature.properties
              ?.adm2_name ||
            "",


        getSize:
          12,


        getColor:
          [
            255,
            245,
            215,
            230,
          ],


        getPixelOffset:
          [
            0,
            -8,
          ],


        getTextAnchor:
          "middle",


        getAlignmentBaseline:
          "center",


        billboard:
          true,


        fontFamily:
          "Arial, sans-serif",


        fontWeight:
          700,


        outlineWidth:
          3,


        outlineColor:
          [
            20,
            15,
            10,
            240,
          ],


        sizeMinPixels:
          9,


        sizeMaxPixels:
          16,


        pickable:
          false,

      });

    }, [
      enrichedGeoJSON,
      visualMode,
    ]);


  // ==========================================================
  // LAYERS
  // ==========================================================

  const layers =
    useMemo(() => {

      const result = [];


      if (districtLayer) {

        result.push(
          districtLayer
        );

      }


      if (labelLayer) {

        result.push(
          labelLayer
        );

      }


      return result;

    }, [
      districtLayer,
      labelLayer,
    ]);


  // ==========================================================
  // LOADING
  // ==========================================================

  if (!geojson) {

    return (

      <div
        style={{
          width:
            "100vw",

          height:
            "100vh",

          display:
            "flex",

          alignItems:
            "center",

          justifyContent:
            "center",

          background:
            "#080808",

          color:
            "#fff",

          fontFamily:
            "Arial, sans-serif",

          fontSize:
            18,

        }}
      >

        Loading Bangladesh
        demographic data...

      </div>

    );

  }


  // ==========================================================
  // ERROR
  // ==========================================================

  if (error) {

    return (

      <div
        style={{
          padding:
            40,

          fontFamily:
            "Arial, sans-serif",

        }}
      >

        <h2>
          Data loading error
        </h2>

        <p>
          {error}
        </p>

      </div>

    );

  }


  // ==========================================================
  // SELECTED DISTRICT
  // ==========================================================

  const selectedProperties =
    selectedDistrict
      ?.properties || {};


  const selectedPopulation =
    Number(
      selectedProperties
        .population_total ||
      0
    );


  const selectedHouseholds =
    Number(
      selectedProperties
        .household_total ||
      0
    );


  const selectedArea =
    Number(
      selectedProperties
        .area_sqkm ||
      0
    );


  const selectedDensity =
    Number(
      selectedProperties
        .population_density ||
      0
    );


  // ==========================================================
  // UI
  // ==========================================================

  return (

    <div
      style={{
        width:
          "100vw",

        height:
          "100vh",

        position:
          "relative",

        overflow:
          "hidden",

        background:
          "#000",

      }}
    >

      {/* ====================================================
          MAP
      ==================================================== */}

      <DeckGL

        viewState={
          viewState
        }

        onViewStateChange={
          ({ viewState }) =>
            setViewState(
              viewState
            )
        }

        controller={
          true
        }

        layers={
          layers
        }

        effects={[
          lightingEffect,
        ]}

      >

        <Map

          mapboxAccessToken={
            MAPBOX_TOKEN
          }

          mapStyle={
            MAP_STYLES[
              basemap
            ]
          }

        >

          <NavigationControl
            position="bottom-right"
          />

          <ScaleControl
            position="bottom-left"
          />

        </Map>

      </DeckGL>


      {/* ====================================================
          TITLE
      ==================================================== */}

      <div
        style={{
          position:
            "absolute",

          top:
            20,

          left:
            20,

          zIndex:
            10,

          padding:
            "18px 22px",

          borderRadius:
            12,

          background:
            "rgba(8,8,8,0.88)",

          backdropFilter:
            "blur(10px)",

          border:
            "1px solid rgba(255,255,255,0.12)",

          boxShadow:
            "0 8px 30px rgba(0,0,0,0.45)",

          color:
            "#fff",

        }}
      >

        <div
          style={{
            fontSize:
              23,

            fontWeight:
              700,

          }}
        >

          Bangladesh
          Demographic DataHub

        </div>


        <div
          style={{
            marginTop:
              5,

            fontSize:
              13,

            color:
              "#aaa",

          }}
        >

          District population
          visualization

        </div>

      </div>


      {/* ====================================================
          CONTROLS
      ==================================================== */}

      <div
        style={{
          position:
            "absolute",

          top:
            20,

          right:
            selectedDistrict
              ? 390
              : 20,

          zIndex:
            20,

          width:
            205,

          padding:
            17,

          borderRadius:
            12,

          background:
            "rgba(5,5,5,0.92)",

          backdropFilter:
            "blur(12px)",

          border:
            "1px solid rgba(255,255,255,0.12)",

          boxShadow:
            "0 8px 30px rgba(0,0,0,0.45)",

          color:
            "#fff",

          transition:
            "right 0.3s ease",

        }}
      >

        <ControlHeading>
          Visualization
        </ControlHeading>


        <ControlRadio
          label="2D Population"
          value="population2d"
          selected={visualMode}
          onChange={changeVisualMode}
        />


        <ControlRadio
          label="3D Population"
          value="population3d"
          selected={visualMode}
          onChange={changeVisualMode}
        />


        <ControlRadio
          label="Boundaries only"
          value="boundaries"
          selected={visualMode}
          onChange={changeVisualMode}
        />


        <Divider />


        <ControlHeading>
          Basemap
        </ControlHeading>


        <ControlRadio
          label="Satellite"
          value="satellite"
          selected={basemap}
          onChange={setBasemap}
        />


        <ControlRadio
          label="Streets"
          value="streets"
          selected={basemap}
          onChange={setBasemap}
        />


        <ControlRadio
          label="Dark"
          value="dark"
          selected={basemap}
          onChange={setBasemap}
        />

      </div>


      {/* ====================================================
          LEGEND
      ==================================================== */}

      {visualMode !==
        "boundaries" && (

        <div
          style={{
            position:
              "absolute",

            right:
              selectedDistrict
                ? 390
                : 20,

            bottom:
              55,

            zIndex:
              10,

            width:
              240,

            padding:
              16,

            borderRadius:
              12,

            background:
              "rgba(5,5,5,0.90)",

            backdropFilter:
              "blur(10px)",

            border:
              "1px solid rgba(255,255,255,0.12)",

            color:
              "#fff",

            transition:
              "right 0.3s ease",

          }}
        >

          <div
            style={{
              fontSize:
                13,

              fontWeight:
                700,

              marginBottom:
                10,

            }}
          >

            Population

          </div>


          <div
            style={{
              height:
                12,

              borderRadius:
                6,

              background:
                "linear-gradient(90deg, #2d6337, #7c9b3b, #d4ad30, #e67d21, #98291c)",

            }}
          />


          <div
            style={{
              display:
                "flex",

              justifyContent:
                "space-between",

              marginTop:
                6,

              fontSize:
                10,

              color:
                "#999",

            }}
          >

            <span>

              Low

            </span>


            <span>

              High

            </span>

          </div>


          {visualMode ===
            "population3d" && (

            <div
              style={{
                marginTop:
                  12,

                paddingTop:
                  10,

                borderTop:
                  "1px solid #333",

                fontSize:
                  11,

                color:
                  "#999",

              }}
            >

              Height represents
              population density.

            </div>

          )}

        </div>

      )}


      {/* ====================================================
          HOVER
      ==================================================== */}

      {hoverInfo?.object && (

        <div
          style={{
            position:
              "absolute",

            left:
              hoverInfo.x +
              15,

            top:
              hoverInfo.y +
              15,

            zIndex:
              50,

            pointerEvents:
              "none",

            minWidth:
              230,

            padding:
              "14px 16px",

            borderRadius:
              10,

            background:
              "rgba(5,5,5,0.95)",

            border:
              "1px solid rgba(255,255,255,0.12)",

            color:
              "#fff",

          }}
        >

          <div
            style={{
              fontSize:
                17,

              fontWeight:
                700,

              marginBottom:
                2,

            }}
          >

            {hoverInfo.object
              .properties
              ?.adm2_name ||
              "Unknown"}

          </div>


          <div
            style={{
              fontSize:
                12,

              color:
                "#888",

              marginBottom:
                10,

            }}
          >

            {hoverInfo.object
              .properties
              ?.adm1_name ||
              ""}

          </div>


          <TooltipRow
            label="Population"
            value={Number(
              hoverInfo.object
                .properties
                ?.population_total ||
              0
            ).toLocaleString()}
          />


          <TooltipRow
            label="Density"
            value={`${Number(
              hoverInfo.object
                .properties
                ?.population_density ||
              0
            ).toLocaleString(
              undefined,
              {
                maximumFractionDigits:
                  1,
              }
            )} / km²`}
          />

        </div>

      )}


      {/* ====================================================
          SIDEBAR
      ==================================================== */}

      {selectedDistrict && (

        <div
          style={{
            position:
              "absolute",

            top:
              0,

            right:
              0,

            bottom:
              0,

            width:
              360,

            zIndex:
              40,

            background:
              "rgba(7,7,7,0.97)",

            backdropFilter:
              "blur(15px)",

            borderLeft:
              "1px solid rgba(255,255,255,0.1)",

            boxShadow:
              "-10px 0 40px rgba(0,0,0,0.5)",

            overflowY:
              "auto",

            color:
              "#fff",

          }}
        >

          <div
            style={{
              padding:
                "25px 22px 20px",

              borderBottom:
                "1px solid #292929",

              position:
                "sticky",

              top:
                0,

              background:
                "rgba(7,7,7,0.97)",

              zIndex:
                5,

            }}
          >

            <button
              onClick={() =>
                setSelectedDistrict(
                  null
                )
              }

              style={{
                position:
                  "absolute",

                top:
                  18,

                right:
                  18,

                width:
                  36,

                height:
                  36,

                border:
                  "1px solid #444",

                borderRadius:
                  "50%",

                background:
                  "#191919",

                color:
                  "#fff",

                fontSize:
                  22,

                cursor:
                  "pointer",

              }}
            >

              ×

            </button>


            <div
              style={{
                fontSize:
                  10,

                textTransform:
                  "uppercase",

                letterSpacing:
                  1.5,

                color:
                  "#777",

                marginBottom:
                  7,

              }}
            >

              District profile

            </div>


            <h2
              style={{
                margin:
                  0,

                paddingRight:
                  45,

                fontSize:
                  29,

              }}
            >

              {selectedProperties
                .adm2_name ||
                "Unknown"}

            </h2>


            <div
              style={{
                marginTop:
                  5,

                color:
                  "#999",

                fontSize:
                  13,

              }}
            >

              {selectedProperties
                .adm1_name ||
                "Bangladesh"}

            </div>

          </div>


          <div
            style={{
              padding:
                "0 22px 30px",

            }}
          >

            <SectionTitle>
              Key statistics
            </SectionTitle>


            <StatCard
              label="TOTAL POPULATION"
              value={
                selectedPopulation
                  .toLocaleString()
              }
            />


            <StatCard
              label="POPULATION DENSITY"
              value={
                selectedDensity
                  ? `${selectedDensity.toLocaleString(
                      undefined,
                      {
                        maximumFractionDigits:
                          1,
                      }
                    )} people/km²`
                  : "N/A"
              }
            />


            <StatCard
              label="HOUSEHOLDS"
              value={
                selectedHouseholds
                  .toLocaleString()
              }
            />


            <StatCard
              label="AREA"
              value={
                selectedArea
                  ? `${selectedArea.toLocaleString(
                      undefined,
                      {
                        maximumFractionDigits:
                          2,
                      }
                    )} km²`
                  : "N/A"
              }
            />


            <SectionTitle>
              Administrative
            </SectionTitle>


            <InfoRow
              label="District"
              value={
                selectedProperties
                  .adm2_name
              }
            />


            <InfoRow
              label="District code"
              value={
                selectedProperties
                  .adm2_pcode
              }
            />


            <InfoRow
              label="Division"
              value={
                selectedProperties
                  .adm1_name
              }
            />


            <InfoRow
              label="Division code"
              value={
                selectedProperties
                  .adm1_pcode
              }
            />


            <SectionTitle>
              Geography
            </SectionTitle>


            <InfoRow
              label="Area"
              value={
                selectedArea
                  ? `${selectedArea.toLocaleString(
                      undefined,
                      {
                        maximumFractionDigits:
                          2,
                      }
                    )} km²`
                  : "N/A"
              }
            />


            <InfoRow
              label="Latitude"
              value={
                selectedProperties
                  .center_lat ??
                "N/A"
              }
            />


            <InfoRow
              label="Longitude"
              value={
                selectedProperties
                  .center_lon ??
                "N/A"
              }
            />


            <SectionTitle>
              Population visualization
            </SectionTitle>


            <InfoRow
              label="Density"
              value={
                selectedDensity
                  ? `${selectedDensity.toLocaleString(
                      undefined,
                      {
                        maximumFractionDigits:
                          1,
                      }
                    )} people/km²`
                  : "N/A"
              }
            />

          </div>

        </div>

      )}


      {/* ====================================================
          STATUS
      ==================================================== */}

      <div
        style={{
          position:
            "absolute",

          left:
            20,

          bottom:
            15,

          zIndex:
            10,

          padding:
            "7px 11px",

          borderRadius:
            7,

          background:
            "rgba(5,5,5,0.85)",

          border:
            "1px solid rgba(255,255,255,0.1)",

          color:
            "#aaa",

          fontSize:
            11,

        }}
      >

        {geojson.features.length}
        {" districts · "}
        {populationData.length}
        {" population records"}

      </div>

    </div>

  );

}


// ============================================================
// 2D COLOR
// ============================================================

function get2DColor(
  population,
  range
) {

  const {
    min,
    max,
  } = range;


  if (
    !population ||
    max <= min
  ) {

    return [
      100,
      130,
      180,
      210,
    ];

  }


  const t =
    Math.max(
      0,
      Math.min(
        1,
        (population - min) /
        (max - min)
      )
    );


  return [

    Math.round(
      225 - t * 150
    ),

    Math.round(
      235 - t * 130
    ),

    Math.round(
      245 - t * 55
    ),

    220,

  ];

}


// ============================================================
// CONTROL HEADING
// ============================================================

function ControlHeading({
  children,
}) {

  return (

    <div
      style={{
        fontSize:
          11,

        fontWeight:
          700,

        textTransform:
          "uppercase",

        letterSpacing:
          1.2,

        color:
          "#888",

        marginBottom:
          11,

      }}
    >

      {children}

    </div>

  );

}


// ============================================================
// RADIO
// ============================================================

function ControlRadio({
  label,
  value,
  selected,
  onChange,
}) {

  return (

    <label
      style={{
        display:
          "flex",

        alignItems:
          "center",

        gap:
          8,

        marginBottom:
          9,

        cursor:
          "pointer",

        fontSize:
          13,

        color:
          selected === value
            ? "#fff"
            : "#888",

      }}
    >

      <input
        type="radio"

        value={value}

        checked={
          selected === value
        }

        onChange={() =>
          onChange(value)
        }

      />

      {label}

    </label>

  );

}


// ============================================================
// DIVIDER
// ============================================================

function Divider() {

  return (

    <div
      style={{
        height:
          1,

        background:
          "#303030",

        margin:
          "16px 0",

      }}
    />

  );

}


// ============================================================
// SECTION TITLE
// ============================================================

function SectionTitle({
  children,
}) {

  return (

    <div
      style={{
        marginTop:
          25,

        marginBottom:
          11,

        fontSize:
          10,

        textTransform:
          "uppercase",

        letterSpacing:
          1.4,

        color:
          "#777",

      }}
    >

      {children}

    </div>

  );

}


// ============================================================
// STAT CARD
// ============================================================

function StatCard({
  label,
  value,
}) {

  return (

    <div
      style={{
        padding:
          "14px 15px",

        marginBottom:
          9,

        borderRadius:
          10,

        background:
          "linear-gradient(135deg, #191919, #111)",

        border:
          "1px solid #292929",

      }}
    >

      <div
        style={{
          color:
            "#777",

          fontSize:
            9,

          letterSpacing:
            1,

          marginBottom:
            6,

        }}
      >

        {label}

      </div>


      <div
        style={{
          fontSize:
            21,

          fontWeight:
            700,

        }}
      >

        {value}

      </div>

    </div>

  );

}


// ============================================================
// INFO ROW
// ============================================================

function InfoRow({
  label,
  value,
}) {

  return (

    <div
      style={{
        display:
          "flex",

        justifyContent:
          "space-between",

        gap:
          15,

        padding:
          "10px 0",

        borderBottom:
          "1px solid #242424",

        fontSize:
          12,

      }}
    >

      <span
        style={{
          color:
            "#777",

          flexShrink:
            0,

        }}
      >

        {label}

      </span>


      <span
        style={{
          color:
            "#ddd",

          textAlign:
            "right",

          wordBreak:
            "break-word",

        }}
      >

        {value || "N/A"}

      </span>

    </div>

  );

}


// ============================================================
// TOOLTIP ROW
// ============================================================

function TooltipRow({
  label,
  value,
}) {

  return (

    <div
      style={{
        display:
          "flex",

        justifyContent:
          "space-between",

        gap:
          15,

        fontSize:
          12,

        marginBottom:
          4,

      }}
    >

      <span
        style={{
          color:
            "#777",

        }}
      >

        {label}

      </span>


      <span
        style={{
          color:
            "#eee",

          fontWeight:
            600,

        }}
      >

        {value}

      </span>

    </div>

  );

}


export default App;