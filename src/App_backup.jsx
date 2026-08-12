import { useEffect, useMemo, useState } from "react";
import DeckGL from "@deck.gl/react";
import { GeoJsonLayer } from "@deck.gl/layers";
import Map from "react-map-gl/mapbox";
import Papa from "papaparse";
import "mapbox-gl/dist/mapbox-gl.css";

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN;

const INITIAL_VIEW_STATE = {
  longitude: 90.4125,
  latitude: 23.685,
  zoom: 6.2,
  pitch: 0,
  bearing: 0,
};

const MAP_STYLES = {
  satellite: "mapbox://styles/mapbox/satellite-streets-v12",
  streets: "mapbox://styles/mapbox/streets-v12",
  dark: "mapbox://styles/mapbox/dark-v11",
};

function App() {
  const [geojson, setGeojson] = useState(null);
  const [populationData, setPopulationData] = useState([]);
  const [basemap, setBasemap] = useState("satellite");

  // Hover information
  const [hoverInfo, setHoverInfo] = useState(null);

  // Selected district for the sidebar
  const [selectedDistrict, setSelectedDistrict] = useState(null);

  const [error, setError] = useState(null);

  // ============================================================
  // LOAD GEOJSON
  // ============================================================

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
        if (!data.features || !Array.isArray(data.features)) {
          throw new Error("Invalid GeoJSON file.");
        }

        setGeojson(data);
      })
      .catch((err) => {
        console.error(err);
        setError(err.message);
      });
  }, []);

  // ============================================================
  // LOAD POPULATION CSV
  // ============================================================

  useEffect(() => {
    Papa.parse("/population 64.csv", {
      download: true,
      header: true,
      skipEmptyLines: true,

      complete: (results) => {
        console.log("Population CSV:", results.data);

        if (results.errors.length > 0) {
          console.warn("CSV errors:", results.errors);
        }

        setPopulationData(results.data);
      },

      error: (err) => {
        console.error(err);
        setError("Could not load population 64.csv");
      },
    });
  }, []);

  // ============================================================
  // CREATE POPULATION LOOKUP
  // ============================================================

  const populationLookup = useMemo(() => {
    const lookup = {};

    populationData.forEach((row) => {
      const district = String(row.District || "")
        .trim()
        .toLowerCase();

      if (!district) return;

      lookup[district] = {
        population: Number(
          String(row.Population_Total || "0").replace(/,/g, "")
        ),

        households: Number(
          String(row.Household_Total || "0").replace(/,/g, "")
        ),

        division: row.Division || "",

        districtGeocode: row.District_Geocode || "",

        divisionGeocode: row.Division_Geocode || "",

        // Keep other CSV columns too
        raw: row,
      };
    });

    return lookup;
  }, [populationData]);

  // ============================================================
  // POPULATION RANGE
  // ============================================================

  const populationRange = useMemo(() => {
    const values = Object.values(populationLookup)
      .map((item) => item.population)
      .filter((value) => Number.isFinite(value) && value > 0);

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
  }, [populationLookup]);

  // ============================================================
  // POPULATION COLOR
  // ============================================================

  function getPopulationColor(population) {
    const { min, max } = populationRange;

    if (!population || max <= min) {
      return [220, 220, 220, 190];
    }

    const normalized = (population - min) / (max - min);

    const r = Math.round(235 - normalized * 190);
    const g = Math.round(245 - normalized * 150);
    const b = Math.round(255 - normalized * 50);

    return [r, g, b, 210];
  }

  // ============================================================
  // JOIN GEOJSON + POPULATION DATA
  // ============================================================

  const enrichedGeoJSON = useMemo(() => {
    if (!geojson) return null;

    return {
      ...geojson,

      features: geojson.features.map((feature) => {
        const districtName = String(
          feature.properties?.adm2_name || ""
        )
          .trim()
          .toLowerCase();

        const population = populationLookup[districtName];

        return {
          ...feature,

          properties: {
            ...feature.properties,

            // Population data
            population_total: population?.population ?? null,

            household_total: population?.households ?? null,

            csv_division: population?.division ?? null,

            district_geocode:
              population?.districtGeocode ?? null,

            division_geocode:
              population?.divisionGeocode ?? null,

            // Keep original CSV information
            population_csv:
              population?.raw ?? null,
          },
        };
      }),
    };
  }, [geojson, populationLookup]);

  // ============================================================
  // FIND AREA FROM GEOJSON
  // ============================================================

  function getArea(properties) {
    const possibleFields = [
      "area_sqkm",
      "area_km2",
      "area_km",
      "area",
      "Area",
      "AREA_SQKM",
    ];

    for (const field of possibleFields) {
      if (
        properties?.[field] !== undefined &&
        properties?.[field] !== null &&
        properties?.[field] !== ""
      ) {
        const value = Number(
          String(properties[field]).replace(/,/g, "")
        );

        if (Number.isFinite(value) && value > 0) {
          return value;
        }
      }
    }

    return null;
  }

  // ============================================================
  // FIND POPULATION DENSITY
  // ============================================================

  function getDensity(properties) {
    const possibleFields = [
      "population_density",
      "density",
      "pop_density",
      "Population_Density",
    ];

    for (const field of possibleFields) {
      if (
        properties?.[field] !== undefined &&
        properties?.[field] !== null &&
        properties?.[field] !== ""
      ) {
        const value = Number(
          String(properties[field]).replace(/,/g, "")
        );

        if (Number.isFinite(value)) {
          return value;
        }
      }
    }

    // If density is not already in the data,
    // calculate it from population / area.
    const area = getArea(properties);

    const population = Number(
      properties?.population_total || 0
    );

    if (area && population) {
      return population / area;
    }

    return null;
  }

  // ============================================================
  // CREATE DISTRICT LAYER
  // ============================================================

  const layers = useMemo(() => {
    if (!enrichedGeoJSON) return [];

    return [
      new GeoJsonLayer({
        id: "bangladesh-districts",

        data: enrichedGeoJSON,

        filled: true,
        stroked: true,

        // --------------------------------------------------------
        // SATELLITE = TRANSPARENT FILL
        // STREETS/DARK = POPULATION CHOROPLETH
        // --------------------------------------------------------

        getFillColor: (feature) => {
          if (basemap === "satellite") {
            return [0, 0, 0, 0];
          }

          return getPopulationColor(
            feature.properties?.population_total
          );
        },

        // District boundary lines
        getLineColor: [255, 255, 255, 240],

        getLineWidth: 1.5,

        lineWidthMinPixels: 1.5,

        pickable: true,

        autoHighlight: true,

        highlightColor: [255, 190, 0, 230],

        // --------------------------------------------------------
        // HOVER
        // --------------------------------------------------------

        onHover: (info) => {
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

        // --------------------------------------------------------
        // CLICK
        // --------------------------------------------------------

        onClick: (info) => {
          if (info.object) {
            setSelectedDistrict(info.object);
          }
        },
      }),
    ];
  }, [enrichedGeoJSON, populationRange, basemap]);

  // ============================================================
  // LOADING SCREEN
  // ============================================================

  if (!geojson) {
    return (
      <div
        style={{
          width: "100vw",
          height: "100vh",

          display: "flex",
          alignItems: "center",
          justifyContent: "center",

          fontFamily: "Arial, sans-serif",

          background: "#f4f6f8",
        }}
      >
        Loading Bangladesh demographic data...
      </div>
    );
  }

  // ============================================================
  // ERROR SCREEN
  // ============================================================

  if (error) {
    return (
      <div
        style={{
          padding: 40,
          fontFamily: "Arial, sans-serif",
        }}
      >
        <h2>Data loading error</h2>

        <p>{error}</p>

        <p>
          Check that these files are inside the public folder:
        </p>

        <pre>
{`public/
├── Districts.geojson
└── population 64.csv`}
        </pre>
      </div>
    );
  }

  // ============================================================
  // SELECTED DISTRICT INFORMATION
  // ============================================================

  const selectedProperties =
    selectedDistrict?.properties || {};

  const selectedPopulation = Number(
    selectedProperties.population_total || 0
  );

  const selectedHouseholds = Number(
    selectedProperties.household_total || 0
  );

  const selectedArea = getArea(selectedProperties);

  const selectedDensity = getDensity(
    selectedProperties
  );

  // ============================================================
  // MAIN APPLICATION
  // ============================================================

  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",

        position: "relative",

        overflow: "hidden",
      }}
    >
      {/* ======================================================
          MAP
      ====================================================== */}

      <DeckGL
        initialViewState={INITIAL_VIEW_STATE}
        controller={true}
        layers={layers}
      >
        <Map
          mapboxAccessToken={MAPBOX_TOKEN}
          mapStyle={MAP_STYLES[basemap]}
        />
      </DeckGL>

      {/* ======================================================
          HEADER
      ====================================================== */}

      <div
        style={{
          position: "absolute",

          top: 20,
          left: 20,

          zIndex: 10,

          background: "rgba(0, 0, 0, 0.82)",

          color: "#ffffff",

          padding: "16px 20px",

          borderRadius: 10,

          boxShadow:
            "0 3px 15px rgba(0,0,0,0.35)",
        }}
      >
        <div
          style={{
            fontSize: 22,
            fontWeight: 700,
          }}
        >
          Bangladesh Demographic DataHub
        </div>

        <div
          style={{
            marginTop: 5,

            fontSize: 13,

            color: "#dddddd",
          }}
        >
          District population visualization
        </div>
      </div>

      {/* ======================================================
          BASEMAP SELECTOR
      ====================================================== */}

      <div
        style={{
          position: "absolute",

          top: 20,
          right: selectedDistrict ? 400 : 20,

          zIndex: 10,

          background: "rgba(0, 0, 0, 0.88)",

          color: "#ffffff",

          padding: 16,

          borderRadius: 10,

          boxShadow:
            "0 3px 15px rgba(0,0,0,0.4)",

          fontSize: 14,

          minWidth: 130,

          transition: "right 0.3s ease",
        }}
      >
        <div
          style={{
            fontWeight: 700,

            marginBottom: 12,

            fontSize: 15,
          }}
        >
          BASEMAP
        </div>

        {Object.keys(MAP_STYLES).map((style) => (
          <label
            key={style}
            style={{
              display: "block",

              marginBottom: 9,

              cursor: "pointer",
            }}
          >
            <input
              type="radio"
              name="basemap"
              value={style}
              checked={basemap === style}
              onChange={() => {
                setBasemap(style);
                setSelectedDistrict(null);
              }}
              style={{
                marginRight: 8,
              }}
            />

            {style === "satellite"
              ? "Satellite"
              : style === "streets"
              ? "Streets"
              : "Dark"}
          </label>
        ))}
      </div>

      {/* ======================================================
          POPULATION LEGEND
      ====================================================== */}

      {basemap !== "satellite" && (
        <div
          style={{
            position: "absolute",

            right: selectedDistrict ? 400 : 20,

            bottom: 45,

            zIndex: 10,

            width: 220,

            padding: 15,

            background:
              "rgba(0, 0, 0, 0.88)",

            color: "#ffffff",

            borderRadius: 10,

            boxShadow:
              "0 3px 15px rgba(0,0,0,0.4)",

            transition: "right 0.3s ease",
          }}
        >
          <div
            style={{
              fontWeight: 700,

              marginBottom: 8,
            }}
          >
            Population
          </div>

          <div
            style={{
              height: 14,

              borderRadius: 4,

              background:
                "linear-gradient(to right, rgb(235,245,255), rgb(45,95,205))",
            }}
          />

          <div
            style={{
              display: "flex",

              justifyContent:
                "space-between",

              marginTop: 5,

              fontSize: 11,

              color: "#dddddd",
            }}
          >
            <span>
              {populationRange.min.toLocaleString()}
            </span>

            <span>
              {populationRange.max.toLocaleString()}
            </span>
          </div>
        </div>
      )}

      {/* ======================================================
          HOVER TOOLTIP
      ====================================================== */}

      {hoverInfo?.object && (
        <div
          style={{
            position: "absolute",

            left: hoverInfo.x + 12,

            top: hoverInfo.y + 12,

            zIndex: 20,

            pointerEvents: "none",

            minWidth: 240,

            padding: 14,

            background:
              "rgba(0, 0, 0, 0.92)",

            color: "#ffffff",

            borderRadius: 8,

            boxShadow:
              "0 4px 20px rgba(0,0,0,0.35)",

            fontSize: 13,

            lineHeight: 1.6,
          }}
        >
          <div
            style={{
              fontSize: 17,

              fontWeight: 700,
            }}
          >
            {selectedProperties?.adm2_name ||
              hoverInfo.object.properties
                ?.adm2_name}
          </div>

          <div
            style={{
              color: "#bbbbbb",

              marginBottom: 8,
            }}
          >
            {hoverInfo.object.properties
              ?.adm1_name}
          </div>

          <div>
            <strong>Population:</strong>{" "}
            {Number(
              hoverInfo.object.properties
                ?.population_total || 0
            ).toLocaleString()}
          </div>

          <div>
            <strong>Households:</strong>{" "}
            {Number(
              hoverInfo.object.properties
                ?.household_total || 0
            ).toLocaleString()}
          </div>

          <div>
            <strong>Density:</strong>{" "}
            {getDensity(
              hoverInfo.object.properties
            )
              ? getDensity(
                  hoverInfo.object.properties
                ).toLocaleString(undefined, {
                  maximumFractionDigits: 1,
                })
              : "N/A"}
            {getDensity(
              hoverInfo.object.properties
            )
              ? " people/km²"
              : ""}
          </div>

          <div
            style={{
              marginTop: 5,

              fontSize: 11,

              color: "#aaaaaa",
            }}
          >
            Click for full details
          </div>
        </div>
      )}

      {/* ======================================================
          DISTRICT INFORMATION SIDEBAR
      ====================================================== */}

      {selectedDistrict && (
        <div
          style={{
            position: "absolute",

            top: 0,
            right: 0,
            bottom: 0,

            width: 360,

            zIndex: 30,

            background:
              "rgba(10, 10, 10, 0.97)",

            color: "#ffffff",

            boxShadow:
              "-5px 0 25px rgba(0,0,0,0.4)",

            overflowY: "auto",

            fontFamily:
              "Arial, sans-serif",
          }}
        >
          {/* ----------------------------------------------
              SIDEBAR HEADER
          ---------------------------------------------- */}

          <div
            style={{
              position: "sticky",

              top: 0,

              zIndex: 5,

              padding: "22px 20px 18px",

              background:
                "rgba(10, 10, 10, 0.98)",

              borderBottom:
                "1px solid #333",
            }}
          >
            <button
              onClick={() =>
                setSelectedDistrict(null)
              }
              style={{
                position: "absolute",

                right: 15,
                top: 15,

                width: 34,
                height: 34,

                border: "none",

                borderRadius: 50,

                background: "#333",

                color: "#ffffff",

                fontSize: 22,

                cursor: "pointer",

                lineHeight: "30px",
              }}
            >
              ×
            </button>

            <div
              style={{
                fontSize: 12,

                color: "#999",

                textTransform:
                  "uppercase",

                letterSpacing: 1,

                marginBottom: 6,
              }}
            >
              District
            </div>

            <h2
              style={{
                margin: 0,

                paddingRight: 40,

                fontSize: 26,

                fontWeight: 700,
              }}
            >
              {selectedProperties.adm2_name ||
                "Unknown District"}
            </h2>

            <div
              style={{
                marginTop: 5,

                color: "#aaa",

                fontSize: 14,
              }}
            >
              {selectedProperties.adm1_name ||
                selectedProperties
                  .csv_division ||
                "Bangladesh"}
            </div>
          </div>

          {/* ----------------------------------------------
              KEY STATISTICS
          ---------------------------------------------- */}

          <div
            style={{
              padding: 20,
            }}
          >
            <div
              style={{
                fontSize: 12,

                color: "#999",

                textTransform:
                  "uppercase",

                letterSpacing: 1,

                marginBottom: 12,
              }}
            >
              Key Statistics
            </div>

            {/* Population */}
            <div
              style={{
                padding: 16,

                marginBottom: 10,

                borderRadius: 10,

                background: "#1b1b1b",

                border:
                  "1px solid #303030",
              }}
            >
              <div
                style={{
                  color: "#999",

                  fontSize: 12,

                  marginBottom: 5,
                }}
              >
                TOTAL POPULATION
              </div>

              <div
                style={{
                  fontSize: 27,

                  fontWeight: 700,
                }}
              >
                {selectedPopulation.toLocaleString()}
              </div>
            </div>

            {/* Households */}
            <div
              style={{
                padding: 16,

                marginBottom: 10,

                borderRadius: 10,

                background: "#1b1b1b",

                border:
                  "1px solid #303030",
              }}
            >
              <div
                style={{
                  color: "#999",

                  fontSize: 12,

                  marginBottom: 5,
                }}
              >
                HOUSEHOLDS
              </div>

              <div
                style={{
                  fontSize: 27,

                  fontWeight: 700,
                }}
              >
                {selectedHouseholds.toLocaleString()}
              </div>
            </div>

            {/* Area */}
            <div
              style={{
                padding: 16,

                marginBottom: 10,

                borderRadius: 10,

                background: "#1b1b1b",

                border:
                  "1px solid #303030",
              }}
            >
              <div
                style={{
                  color: "#999",

                  fontSize: 12,

                  marginBottom: 5,
                }}
              >
                AREA
              </div>

              <div
                style={{
                  fontSize: 22,

                  fontWeight: 700,
                }}
              >
                {selectedArea
                  ? `${selectedArea.toLocaleString(
                      undefined,
                      {
                        maximumFractionDigits: 2,
                      }
                    )} km²`
                  : "N/A"}
              </div>
            </div>

            {/* Density */}
            <div
              style={{
                padding: 16,

                marginBottom: 20,

                borderRadius: 10,

                background: "#1b1b1b",

                border:
                  "1px solid #303030",
              }}
            >
              <div
                style={{
                  color: "#999",

                  fontSize: 12,

                  marginBottom: 5,
                }}
              >
                POPULATION DENSITY
              </div>

              <div
                style={{
                  fontSize: 22,

                  fontWeight: 700,
                }}
              >
                {selectedDensity
                  ? `${selectedDensity.toLocaleString(
                      undefined,
                      {
                        maximumFractionDigits: 1,
                      }
                    )} people/km²`
                  : "N/A"}
              </div>
            </div>

            {/* ------------------------------------------
                ADMINISTRATIVE INFORMATION
            ------------------------------------------ */}

            <div
              style={{
                fontSize: 12,

                color: "#999",

                textTransform:
                  "uppercase",

                letterSpacing: 1,

                marginBottom: 12,
              }}
            >
              Administrative Information
            </div>

            <div
              style={{
                borderTop:
                  "1px solid #303030",
              }}
            >
              <InfoRow
                label="District"
                value={
                  selectedProperties.adm2_name
                }
              />

              <InfoRow
                label="Division"
                value={
                  selectedProperties.adm1_name ||
                  selectedProperties
                    .csv_division
                }
              />

              <InfoRow
                label="District Code"
                value={
                  selectedProperties
                    .district_geocode ||
                  "N/A"
                }
              />

              <InfoRow
                label="Division Code"
                value={
                  selectedProperties
                    .division_geocode ||
                  "N/A"
                }
              />
            </div>

            {/* ------------------------------------------
                OTHER GEOJSON INFORMATION
            ------------------------------------------ */}

            <div
              style={{
                marginTop: 25,

                fontSize: 12,

                color: "#999",

                textTransform:
                  "uppercase",

                letterSpacing: 1,

                marginBottom: 12,
              }}
            >
              Other Available Information
            </div>

            <div>
              {Object.entries(
                selectedProperties
              )
                .filter(
                  ([key, value]) =>
                    value !== null &&
                    value !== undefined &&
                    value !== "" &&
                    ![
                      "population_total",
                      "household_total",
                      "csv_division",
                      "district_geocode",
                      "division_geocode",
                      "population_csv",
                    ].includes(key) &&
                    typeof value !== "object"
                )
                .map(([key, value]) => (
                  <InfoRow
                    key={key}
                    label={formatLabel(key)}
                    value={formatValue(value)}
                  />
                ))}
            </div>

            {/* ------------------------------------------
                DATA SOURCE
            ------------------------------------------ */}

            <div
              style={{
                marginTop: 25,

                padding: 14,

                borderRadius: 8,

                background: "#151515",

                border:
                  "1px solid #292929",

                fontSize: 11,

                color: "#888",

                lineHeight: 1.5,
              }}
            >
              <strong
                style={{
                  color: "#aaa",
                }}
              >
                Data
              </strong>

              <br />

              District boundaries:
              Districts.geojson

              <br />

              Population:
              population 64.csv
            </div>
          </div>
        </div>
      )}

      {/* ======================================================
          STATUS
      ====================================================== */}

      <div
        style={{
          position: "absolute",

          left: 20,

          bottom: 15,

          zIndex: 10,

          padding: "6px 10px",

          background:
            "rgba(0, 0, 0, 0.82)",

          color: "#ffffff",

          borderRadius: 6,

          fontSize: 12,
        }}
      >
        {geojson.features.length} districts ·{" "}
        {populationData.length} population records
      </div>
    </div>
  );
}

// ============================================================
// INFORMATION ROW COMPONENT
// ============================================================

function InfoRow({ label, value }) {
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
          "1px solid #292929",

        fontSize: 13,
      }}
    >
      <span
        style={{
          color: "#888",

          flexShrink: 0,
        }}
      >
        {label}
      </span>

      <span
        style={{
          color: "#eeeeee",

          textAlign: "right",

          wordBreak: "break-word",
        }}
      >
        {value || "N/A"}
      </span>
    </div>
  );
}

// ============================================================
// FORMAT PROPERTY LABEL
// ============================================================

function formatLabel(key) {
  return key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) =>
      letter.toUpperCase()
    );
}

// ============================================================
// FORMAT PROPERTY VALUE
// ============================================================

function formatValue(value) {
  if (
    typeof value === "number"
  ) {
    return value.toLocaleString();
  }

  return String(value);
}

export default App;