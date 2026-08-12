import { useEffect, useMemo, useState } from "react";

import DeckGL from "@deck.gl/react";
import { GeoJsonLayer } from "@deck.gl/layers";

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
// MAPBOX
// ============================================================

const MAPBOX_TOKEN =
  import.meta.env.VITE_MAPBOX_TOKEN;


// ============================================================
// INITIAL CAMERA
// ============================================================

const INITIAL_VIEW = {
  longitude: 90.4125,
  latitude: 23.685,
  zoom: 6.05,
  pitch: 0,
  bearing: 0,
};


// ============================================================
// MAP STYLES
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

const MAX_ELEVATION = 55000;


// ============================================================
// LIGHTING
// ============================================================

const ambientLight = new AmbientLight(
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
      direction: [-3, -4, -5],
    }
  );

const lightingEffect =
  new LightingEffect({
    ambientLight,
    directionalLight,
  });


// ============================================================
// SIDEBAR DATA
// ============================================================

const SIDEBAR_GROUPS = [
  {
    title: "Population",

    fields: [
      ["Total population", "population_total", "number"],
      ["Male population", "population_male", "number"],
      ["Female population", "population_female", "number"],
      ["Hijra population", "population_hijra", "number"],
      ["Rural population", "population_rural", "number"],
      ["Urban population", "population_urban", "number"],
      ["Population density", "population_density", "density"],
      ["Population growth rate", "population_growth_rate", "percent"],
      ["Sex ratio", "sex_ratio", "decimal"],
      ["Dependency ratio", "dependency_ratio", "decimal"],
      ["Average household size", "average_household_size", "decimal"],
      ["Total households", "households_total", "number"],
    ],
  },

  {
    title: "Education & Youth",

    fields: [
      ["Literacy rate (age 7+)", "literacy_rate_7plus", "percent"],
      ["Male literacy rate (age 7+)", "literacy_rate_7plus_male", "percent"],
      ["Female literacy rate (age 7+)", "literacy_rate_7plus_female", "percent"],
      ["NEET rate (age 15–24)", "neet_rate_15_24", "percent"],
      ["Male NEET rate (age 15–24)", "neet_rate_15_24_male", "percent"],
      ["Female NEET rate (age 15–24)", "neet_rate_15_24_female", "percent"],
    ],
  },

  {
    title: "Digital Access & Finance",

    fields: [
      ["Mobile phone rate (age 5+)", "mobile_phone_rate_5plus", "percent"],
      ["Internet user rate (age 5+)", "internet_user_rate_5plus", "percent"],
      ["Financial account rate", "financial_account_rate", "percent"],
      ["Mobile banking rate", "mobile_banking_rate", "percent"],
    ],
  },

  {
    title: "Religion",

    fields: [
      ["Muslim population", "population_muslim", "number"],
      ["Hindu population", "population_hindu", "number"],
      ["Christian population", "population_christian", "number"],
      ["Buddhist population", "population_buddhist", "number"],
      ["Other religions", "population_other_religions", "number"],
    ],
  },

  {
    title: "Disability & Migration",

    fields: [
      ["Persons with disability", "persons_with_disability", "number"],
      ["Returned migrants", "returned_migrants", "number"],
      ["Returned migrant rate", "returned_migrant_rate", "percent"],
      [
        "Remittance-recipient households",
        "remittance_recipient_households",
        "number",
      ],
    ],
  },

  {
    title: "Employment",

    fields: [
      ["Employed in agriculture", "employed_agriculture", "number"],
      ["Employed in industry", "employed_industry", "number"],
      ["Employed in services", "employed_services", "number"],
    ],
  },

  {
    title: "Housing",

    fields: [
      ["Pucca households", "pucca_households_rate", "percent"],
      ["Semi-pucca households", "semi_pucca_households_rate", "percent"],
      ["Kancha households", "kancha_households_rate", "percent"],
    ],
  },

  {
    title: "Water, Sanitation & Electricity",

    fields: [
      ["Tube-well water", "tube_well_water_rate", "percent"],
      [
        "No latrine / open defecation",
        "no_latrine_open_defecation_rate",
        "percent",
      ],
      ["National grid electricity", "national_grid_rate", "percent"],
      ["Solar electricity", "solar_electricity_rate", "percent"],
      ["No electricity connection", "no_electricity_rate", "percent"],
    ],
  },

  {
    title: "Geography & Administrative",

    fields: [
      ["District", "district", "text"],
      ["District code", "district_code", "text"],
      ["Division", "division", "text"],
      ["Division code", "division_code", "text"],
    ],
  },
];


// ============================================================
// APP
// ============================================================

function App() {
  const [geojson, setGeojson] = useState(null);

  const [populationData, setPopulationData] =
    useState([]);

  const [basemap, setBasemap] =
    useState("satellite");

  const [visualMode, setVisualMode] =
    useState("population2d");

  const [viewState, setViewState] =
    useState(INITIAL_VIEW);

  const [hoverInfo, setHoverInfo] =
    useState(null);

  const [selectedDistrict, setSelectedDistrict] =
    useState(null);

  const [error, setError] =
    useState(null);


  // ==========================================================
  // LOAD GEOJSON
  // ==========================================================

  useEffect(() => {
    fetch("/Districts_optimized_compatible.geojson")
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
          "GeoJSON:",
          data.features?.length,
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
  // LOAD CSV
  // ==========================================================

  useEffect(() => {
    Papa.parse("/population 64.csv", {
      download: true,

      header: true,

      skipEmptyLines: true,

      complete: (results) => {
        console.log(
          "Population:",
          results.data.length,
          "records"
        );

        setPopulationData(results.data);
      },

      error: (err) => {
        console.error(err);

        setError(
          "Could not load population 64.csv"
        );
      },
    });
  }, []);


  // ==========================================================
  // POPULATION LOOKUP
  // ==========================================================

  const populationLookup =
    useMemo(() => {
      const lookup = {};

      populationData.forEach((row) => {
        const district =
          String(row.district || "")
            .trim()
            .toLowerCase();

        if (!district) return;

        lookup[district] = row;
      });

      return lookup;
    }, [populationData]);


  // ==========================================================
  // MERGE GEOJSON + CSV
  // ==========================================================

  const enrichedGeoJSON =
    useMemo(() => {
      if (!geojson) {
        return null;
      }

      return {
        ...geojson,

        features:
          geojson.features.map((feature) => {
            const districtName =
              String(
                feature.properties?.adm2_name || ""
              )
                .trim()
                .toLowerCase();

            const row =
              populationLookup[districtName];

            const population =
              toNumber(
                row?.population_total
              );

            const density =
              toNumber(
                row?.population_density
              );

            const area =
              toNumber(
                row?.area_sqkm ??
                  feature.properties?.area_sqkm
              );

            return {
              ...feature,

              properties: {
                ...feature.properties,

                ...(row || {}),

                population_total:
                  population,

                population_density:
                  density,

                area_sqkm:
                  area,

                district:
                  row?.district ||
                  feature.properties?.adm2_name,

                division:
                  row?.division ||
                  feature.properties?.adm1_name,

                district_code:
                  row?.district_code ||
                  feature.properties?.adm2_pcode ||
                  "",

                division_code:
                  row?.division_code ||
                  feature.properties?.adm1_pcode ||
                  "",
              },
            };
          }),
      };
    }, [
      geojson,
      populationLookup,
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
          .map((feature) =>
            toNumber(
              feature.properties
                ?.population_total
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
        min: Math.min(...values),
        max: Math.max(...values),
      };
    }, [
      enrichedGeoJSON,
    ]);


  // ==========================================================
  // MAX DENSITY
  // ==========================================================

  const maxDensity =
    useMemo(() => {
      if (!enrichedGeoJSON) {
        return 1;
      }

      const values =
        enrichedGeoJSON.features
          .map((feature) =>
            toNumber(
              feature.properties
                ?.population_density
            )
          )
          .filter(
            (value) =>
              Number.isFinite(value) &&
              value > 0
          );

      return values.length
        ? Math.max(...values)
        : 1;
    }, [
      enrichedGeoJSON,
    ]);


  // ==========================================================
  // VISUAL MODE CHANGE
  // ==========================================================

  function changeVisualMode(mode) {
    setVisualMode(mode);

    setHoverInfo(null);

    setSelectedDistrict(null);

    if (mode === "population3d") {
      setViewState((current) => ({
        ...current,

        pitch: 52,

        bearing: -8,
      }));
    } else {
      setViewState((current) => ({
        ...current,

        pitch: 0,

        bearing: 0,
      }));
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
        /*
         * Different layer ID for each mode.
         *
         * This prevents Deck.gl from retaining
         * the previous visual state.
         */

        id:
          `bangladesh-districts-${visualMode}`,

        data:
          enrichedGeoJSON,


        // ====================================================
        // FILL
        // ====================================================

        /*
         * IMPORTANT:
         *
         * Always keep the polygon filled internally.
         *
         * In boundaries mode the fill is transparent,
         * but the polygon remains pickable.
         *
         * This makes popup + sidebar work when clicking
         * anywhere inside a district.
         */

        filled: true,

        getFillColor:
          (feature) => {
            if (isBoundaries) {
              return [
                0,
                0,
                0,
                0,
              ];
            }

            return getPopulationColor(
              feature.properties
                ?.population_total,

              populationRange
            );
          },


        // ====================================================
        // 3D
        // ====================================================

        extruded:
          is3D,

        getElevation:
          (feature) => {
            if (!is3D) {
              return 0;
            }

            return getDistrictElevation(
              feature,
              maxDensity
            );
          },


        // ====================================================
        // MATERIAL
        // ====================================================

        material:
          is3D
            ? {
                ambient: 0.3,

                diffuse: 0.8,

                shininess: 25,

                specularColor: [
                  255,
                  235,
                  200,
                ],
              }
            : false,


        // ====================================================
        // BOUNDARY LINES
        // ====================================================

        stroked: true,

        getLineColor:
          (feature) => {
            if (
              selectedDistrict ===
              feature
            ) {
              return [
                255,
                255,
                255,
                255,
              ];
            }

            if (isBoundaries) {
              return [
                255,
                255,
                255,
                240,
              ];
            }

            if (is3D) {
              return [
                40,
                25,
                15,
                220,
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


        // ====================================================
        // INTERACTION
        // ====================================================

        pickable: true,

        autoHighlight: true,

        highlightColor: [
          255,
          255,
          255,
          80,
        ],


        // ====================================================
        // HOVER
        // ====================================================

        onHover:
          (info) => {
            if (info.object) {
              setHoverInfo({
                x: info.x,
                y: info.y,
                object: info.object,
              });
            } else {
              setHoverInfo(null);
            }
          },


        // ====================================================
        // CLICK
        // ====================================================

        onClick:
          (info) => {
            if (info.object) {
              setSelectedDistrict(
                info.object
              );

              setHoverInfo(null);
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
  // LAYERS
  // ==========================================================

  const layers =
    useMemo(() => {
      return districtLayer
        ? [districtLayer]
        : [];
    }, [
      districtLayer,
    ]);


  // ==========================================================
  // LOADING
  // ==========================================================

  if (!geojson) {
    return (
      <div
        style={
          loadingStyle
        }
      >
        Loading Bangladesh demographic data...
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
          padding: 40,

          background:
            "#080808",

          color:
            "#fff",

          minHeight:
            "100vh",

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
    selectedDistrict?.properties ||
    {};


  // ==========================================================
  // MAIN UI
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
        key={
          `deck-${visualMode}`
        }

        viewState={
          viewState
        }

        onViewStateChange={
          ({ viewState }) =>
            setViewState(
              viewState
            )
        }

        controller={true}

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

          top: 20,

          left: 20,

          zIndex: 10,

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
          Bangladesh Demographic DataHub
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
          BBS Population & Housing Census 2022
        </div>

      </div>


      {/* ====================================================
          CONTROLS
      ==================================================== */}

      <div
        style={{
          position:
            "absolute",

          top: 20,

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

          color:
            "#fff",

          transition:
            "right 0.25s ease",
        }}
      >

        <ControlHeading>
          Visualization
        </ControlHeading>


        <ControlRadio
          label="2D Population"

          value="population2d"

          selected={
            visualMode
          }

          onChange={
            changeVisualMode
          }
        />


        <ControlRadio
          label="3D Population"

          value="population3d"

          selected={
            visualMode
          }

          onChange={
            changeVisualMode
          }
        />


        <ControlRadio
          label="Boundaries only"

          value="boundaries"

          selected={
            visualMode
          }

          onChange={
            changeVisualMode
          }
        />


        <Divider />


        <ControlHeading>
          Basemap
        </ControlHeading>


        <ControlRadio
          label="Satellite"

          value="satellite"

          selected={
            basemap
          }

          onChange={
            setBasemap
          }
        />


        <ControlRadio
          label="Streets"

          value="streets"

          selected={
            basemap
          }

          onChange={
            setBasemap
          }
        />


        <ControlRadio
          label="Dark"

          value="dark"

          selected={
            basemap
          }

          onChange={
            setBasemap
          }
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
              245,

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
              "right 0.25s ease",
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
                14,

              borderRadius:
                7,

              background:
                "linear-gradient(90deg, #087f5b 0%, #2ca25f 18%, #a6d854 35%, #fee08b 52%, #fdae61 68%, #f46d43 82%, #d73027 92%, #7b3294 100%)",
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
              Lower
            </span>

            <span>
              Higher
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
              Height represents population density.
            </div>

          )}

        </div>

      )}


      {/* ====================================================
          HOVER POPUP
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
              240,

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

            boxShadow:
              "0 8px 25px rgba(0,0,0,0.45)",
          }}
        >

          <div
            style={{
              fontSize:
                17,

              fontWeight:
                700,

              marginBottom:
                10,
            }}
          >
            {
              getDistrictName(
                hoverInfo.object
              )
            }
          </div>


          <TooltipRow
            label="Population"

            value={
              formatNumber(
                hoverInfo.object
                  .properties
                  ?.population_total
              )
            }
          />


          <TooltipRow
            label="Density"

            value={
              formatDensity(
                hoverInfo.object
                  .properties
                  ?.population_density
              )
            }
          />


          <TooltipRow
            label="Literacy"

            value={
              formatPercent(
                hoverInfo.object
                  .properties
                  ?.literacy_rate_7plus
              )
            }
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

            top: 0,

            right: 0,

            bottom: 0,

            width:
              360,

            zIndex: 40,

            background:
              "rgba(7,7,7,0.97)",

            backdropFilter:
              "blur(15px)",

            borderLeft:
              "1px solid rgba(255,255,255,0.1)",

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

              top: 0,

              background:
                "rgba(7,7,7,0.97)",

              zIndex: 5,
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

                top: 18,

                right: 18,

                width: 36,

                height: 36,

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
                margin: 0,

                paddingRight:
                  45,

                fontSize:
                  29,
              }}
            >
              {
                getDistrictName(
                  selectedDistrict
                )
              }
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
              {
                selectedProperties
                  .division ||
                selectedProperties
                  .adm1_name ||
                "Bangladesh"
              }
            </div>

          </div>


          <div
            style={{
              padding:
                "0 22px 30px",
            }}
          >

            {SIDEBAR_GROUPS.map(
              (group) => (

                <SidebarGroup
                  key={
                    group.title
                  }

                  title={
                    group.title
                  }

                  properties={
                    selectedProperties
                  }

                  fields={
                    group.fields
                  }
                />

              )
            )}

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

          left: 20,

          bottom: 15,

          zIndex: 10,

          padding:
            "7px 11px",

          borderRadius: 7,

          background:
            "rgba(5,5,5,0.85)",

          border:
            "1px solid rgba(255,255,255,0.1)",

          color:
            "#aaa",

          fontSize: 11,
        }}
      >
        {geojson.features.length} districts ·{" "}
        {populationData.length} population records
      </div>

    </div>
  );
}


// ============================================================
// POPULATION COLOR SCALE
// ============================================================

function getPopulationColor(
  population,
  range
) {
  const min =
    range.min;

  const max =
    range.max;

  if (
    population === null ||
    population === undefined ||
    max <= min
  ) {
    return [
      90,
      120,
      100,
      240,
    ];
  }


  /*
   * Logarithmic normalization prevents
   * the largest districts from dominating
   * the entire map.
   */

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


  const stops = [
    {
      p: 0.00,
      c: [
        8,
        127,
        91,
      ],
    },

    {
      p: 0.18,
      c: [
        44,
        162,
        95,
      ],
    },

    {
      p: 0.35,
      c: [
        166,
        217,
        106,
      ],
    },

    {
      p: 0.52,
      c: [
        254,
        224,
        139,
      ],
    },

    {
      p: 0.68,
      c: [
        253,
        174,
        97,
      ],
    },

    {
      p: 0.82,
      c: [
        244,
        109,
        67,
      ],
    },

    {
      p: 0.92,
      c: [
        215,
        48,
        39,
      ],
    },

    {
      p: 1.00,
      c: [
        123,
        50,
        148,
      ],
    },
  ];


  let lower =
    stops[0];

  let upper =
    stops[
      stops.length - 1
    ];


  for (
    let i = 0;
    i <
    stops.length - 1;
    i++
  ) {
    if (
      t >= stops[i].p &&
      t <= stops[i + 1].p
    ) {
      lower =
        stops[i];

      upper =
        stops[i + 1];

      break;
    }
  }


  const localT =
    (t - lower.p) /
    (upper.p - lower.p);


  return [
    Math.round(
      lower.c[0] +
        (
          upper.c[0] -
          lower.c[0]
        ) *
          localT
    ),

    Math.round(
      lower.c[1] +
        (
          upper.c[1] -
          lower.c[1]
        ) *
          localT
    ),

    Math.round(
      lower.c[2] +
        (
          upper.c[2] -
          lower.c[2]
        ) *
          localT
    ),

    245,
  ];
}


// ============================================================
// 3D ELEVATION
// ============================================================

function getDistrictElevation(
  feature,
  maxDensity
) {
  const density =
    toNumber(
      feature.properties
        ?.population_density
    );


  if (
    !density ||
    density <= 0
  ) {
    return 0;
  }


  const normalized =
    Math.log(
      density + 1
    ) /
    Math.log(
      maxDensity + 1
    );


  return (
    Math.pow(
      Math.max(
        0,
        Math.min(
          1,
          normalized
        )
      ),
      0.72
    ) *
    MAX_ELEVATION
  );
}


// ============================================================
// FORMATTERS
// ============================================================

function toNumber(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }


  const number =
    Number(
      String(value)
        .replace(
          /,/g,
          ""
        )
        .trim()
    );


  return Number.isFinite(
    number
  )
    ? number
    : null;
}


function formatNumber(
  value
) {
  const number =
    toNumber(value);

  return number === null
    ? "N/A"
    : number.toLocaleString();
}


function formatPercent(
  value
) {
  const number =
    toNumber(value);

  return number === null
    ? "N/A"
    : `${number.toLocaleString(
        undefined,
        {
          maximumFractionDigits: 2,
        }
      )}%`;
}


function formatDensity(
  value
) {
  const number =
    toNumber(value);

  return number === null
    ? "N/A"
    : `${number.toLocaleString(
        undefined,
        {
          maximumFractionDigits: 1,
        }
      )} / km²`;
}


function formatDecimal(
  value
) {
  const number =
    toNumber(value);

  return number === null
    ? "N/A"
    : number.toLocaleString(
        undefined,
        {
          maximumFractionDigits: 2,
        }
      );
}


function getDistrictName(
  feature
) {
  return (
    feature?.properties
      ?.district ||

    feature?.properties
      ?.adm2_name ||

    "Unknown district"
  );
}


function formatField(
  value,
  type
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return "N/A";
  }


  if (
    type === "number"
  ) {
    return formatNumber(
      value
    );
  }


  if (
    type === "percent"
  ) {
    return formatPercent(
      value
    );
  }


  if (
    type === "density"
  ) {
    return formatDensity(
      value
    );
  }


  if (
    type === "decimal"
  ) {
    return formatDecimal(
      value
    );
  }


  return String(value);
}


// ============================================================
// SIDEBAR
// ============================================================

function SidebarGroup({
  title,
  properties,
  fields,
}) {
  return (
    <div>

      <SectionTitle>
        {title}
      </SectionTitle>


      {fields.map(
        ([
          label,
          key,
          type,
        ]) => (
          <InfoRow
            key={key}

            label={label}

            value={
              formatField(
                properties?.[
                  key
                ],
                type
              )
            }
          />
        )
      )}

    </div>
  );
}


// ============================================================
// UI COMPONENTS
// ============================================================

function ControlHeading({
  children,
}) {
  return (
    <div
      style={{
        fontSize: 11,

        fontWeight: 700,

        textTransform:
          "uppercase",

        letterSpacing:
          1.2,

        color: "#888",

        marginBottom: 11,
      }}
    >
      {children}
    </div>
  );
}


function ControlRadio({
  label,
  value,
  selected,
  onChange,
}) {
  return (
    <label
      style={{
        display: "flex",

        alignItems:
          "center",

        gap: 8,

        marginBottom: 9,

        cursor: "pointer",

        fontSize: 13,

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


function Divider() {
  return (
    <div
      style={{
        height: 1,

        background:
          "#303030",

        margin:
          "16px 0",
      }}
    />
  );
}


function SectionTitle({
  children,
}) {
  return (
    <div
      style={{
        marginTop: 25,

        marginBottom: 11,

        fontSize: 10,

        textTransform:
          "uppercase",

        letterSpacing:
          1.4,

        color: "#777",
      }}
    >
      {children}
    </div>
  );
}


function InfoRow({
  label,
  value,
}) {
  return (
    <div
      style={{
        display: "flex",

        justifyContent:
          "space-between",

        gap: 15,

        padding:
          "10px 0",

        borderBottom:
          "1px solid #242424",

        fontSize: 12,
      }}
    >

      <span
        style={{
          color: "#777",

          flexShrink: 0,
        }}
      >
        {label}
      </span>


      <span
        style={{
          color: "#ddd",

          textAlign: "right",

          wordBreak:
            "break-word",
        }}
      >
        {value || "N/A"}
      </span>

    </div>
  );
}


function TooltipRow({
  label,
  value,
}) {
  return (
    <div
      style={{
        display: "flex",

        justifyContent:
          "space-between",

        gap: 15,

        fontSize: 12,

        marginBottom: 5,
      }}
    >

      <span
        style={{
          color: "#777",
        }}
      >
        {label}
      </span>


      <span
        style={{
          color: "#eee",

          fontWeight: 600,
        }}
      >
        {value}
      </span>

    </div>
  );
}


// ============================================================
// LOADING STYLE
// ============================================================

const loadingStyle = {
  width: "100vw",

  height: "100vh",

  display: "flex",

  alignItems: "center",

  justifyContent: "center",

  background: "#080808",

  color: "#fff",

  fontFamily:
    "Arial, sans-serif",

  fontSize: 18,
};


export default App;