# Cerca de Ti — Versión Web

**Cerca de Ti** es una aplicación web de recomendación de locales gastronómicos (**restaurantes, cafeterías y bares**) desarrollada para la primera unidad del curso de **Sistemas de Recomendación**.

Combina un modelo de **filtrado colaborativo basado en ítems (*item-based*)** entrenado con datos reales de Yelp en **Philadelphia** junto con un parámetro configurable de **equidad para negocios pequeños ($\alpha$)**, ejecutándose completamente en el navegador del usuario (sin servidor ni conexión a internet requerida para calcular recomendaciones).

---

## ¿Cómo funciona?

1. **Entrenamiento y exportación (`exportar_modelo.py`):**
   - Limpia las reseñas y aplica filtrado iterativo *k-core* ($\ge 5$ reseñas por usuario y por local).
   - Calcula sesgos regularizados por negocio ($b_i$, `REG_I = 25`) y por usuario ($b_u$, `REG_U = 10`) respecto a la media global ($\mu = 3.8509$).
   - Calcula la similitud **coseno ajustada** entre ítems con *shrinkage* ($\lambda = 100$) y exporta los **$K = 40$ vecinos más parecidos** por local.
2. **Recomendación en cliente (`app.js` + `modelo.js`):**
   - Estima al instante la calificación esperada para cada local no visitado y muestra explicaciones personalizadas (*"Porque te gustó..."*).
   - Permite ajustar el parámetro $\alpha \in [0.0, 0.5]$ para impulsar a las **"Joyas del barrio"** (locales fuera del 20 % más popular).

### Métricas del modelo incluido

| Métrica / Dato | Valor |
| --- | --- |
| **Locales** | 5,643 |
| **Usuarios** | 27,342 |
| **Calificaciones** | 418,152 |
| **Sparsity** | 99.73 % |
| **RMSE / MAE** | 1.149 / 0.925 |

---

## Archivos del proyecto

- `index.html`: Estructura principal de la aplicación web.
- `styles.css`: Estilos de interfaz y soporte automático de modo claro/oscuro.
- `app.js`: Vistas (*Inicio*, *Explorar* con mapa SVG, *Detalle*, *Guardados* y *Tus gustos*) y motor de recomendación.
- `modelo.js`: Modelo preentrenado embebido para uso 100 % offline.
- `exportar_modelo.py`: Script en Python (`numpy`, `pandas`, `scipy`) para regenerar el modelo desde los CSV filtrados.

## Cómo ejecutarlo

- **Aplicación web:** abre directamente `index.html` en cualquier navegador moderno (Chrome, Edge, Firefox).
- **Regenerar el modelo (opcional):**
  ```bash
  python exportar_modelo.py resultados modelo_web.json
  ```
