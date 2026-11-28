An interactive geospatial web dashboard and analytical data hub exploring granular demographic, household, and socioeconomic indicators from the  Bangladesh Bureau of Statistics (BBS) 2022 Population and Housing Census .

 Live Application:  [https://bd-demographic-datahub.vercel.app/](https://bd-demographic-datahub.vercel.app/)

**Overview**
Public census reports in Bangladesh contain rich local-level insights across administrative tiers, yet they are often locked inside multi-table PDFs and unlinked spreadsheets.  Bangladesh Demographic DataHub  bridges sociological research and spatial data engineering to transform raw BBS 2022 Census tables (`C-01` through `C-18`) into fast, browser-based choropleth maps and comparative visual narratives for researchers, planners, journalists, and general audiences.

**Key Features**

*  Multi-Tier Spatial Exploration:  Interactive choropleth mapping spanning administrative boundaries down to district, upazila, union/ward, and village/mahalla levels.
*  Comprehensive Census Coverage:  Integrates standardized metrics from BBS 2022 Population and Housing Census tables (`C-01` to `C-18`), including population density, age-sex structure, literacy, education, housing conditions, disability, and household utilities.
*  High-Performance Client & Analytical Querying:  Powered by DuckDB and optimized GeoJSON/vector geometries for smooth zooming, filtering, and instant metric switching in the browser.
*  Responsive & Mobile-Optimized UI:  Designed for clean visual inspection across both desktop research workflows and mobile devices.

 **  Data Pipeline & Architecture**
   BBS 2022 Census Tables (C-01 – C-18) + Administrative Shapefiles
       │
       ▼  Python (pandas, openpyxl, GeoPandas)
Data Cleaning, Normalization & Spatial Key Reconciliation
       │
       ▼  DuckDB & SQL
Relational Aggregation & Schema Validation
       │
       ▼  MapLibre GL JS / Mapbox + HTML/CSS/JS
Interactive Choropleth Dashboard (Deployed on Vercel)
