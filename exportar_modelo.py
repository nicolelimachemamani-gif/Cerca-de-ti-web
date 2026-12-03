# Exporta el modelo item-based entrenado (sesgos + vecinos más parecidos) a JSON para la web.
import json, sys
import numpy as np, pandas as pd, scipy.sparse as sp

CARPETA = sys.argv[1] if len(sys.argv) > 1 else "resultados"
SALIDA = sys.argv[2] if len(sys.argv) > 2 else "modelo_web.json"
K_VECINOS, LAM, REG_I, REG_U = 40, 100, 25, 10

TIPOS = {"Restaurante": {"Restaurants"}, "Cafetería": {"Coffee & Tea", "Cafes"},
         "Bar": {"Bars", "Pubs", "Cocktail Bars", "Wine Bars", "Beer Bar", "Sports Bars",
                 "Dive Bars", "Lounges", "Brewpubs", "Gastropubs"}}
GENERICAS = {"Restaurants", "Food", "Nightlife", "Bars", "Coffee & Tea", "Cafes"}

neg = pd.read_csv(f"{CARPETA}/negocios_filtrados_v2.csv")
res = pd.read_csv(f"{CARPETA}/resenas_filtradas_v2.csv")

# limpieza igual que en el notebook
res = res.dropna(subset=["user_id", "business_id", "stars", "date"])
res["date"] = pd.to_datetime(res["date"], errors="coerce")
res = res.dropna(subset=["date"]).sort_values("date").drop_duplicates(["user_id", "business_id"], keep="last")
while True:
    cu, ci = res["user_id"].value_counts(), res["business_id"].value_counts()
    ok = res["user_id"].map(cu).ge(5) & res["business_id"].map(ci).ge(5)
    if ok.all(): break
    res = res[ok]
neg = neg[neg["business_id"].isin(res["business_id"].unique())].reset_index(drop=True)
idx = {b: k for k, b in enumerate(neg["business_id"])}
uid = {u: k for k, u in enumerate(res["user_id"].unique())}
u = res["user_id"].map(uid).values; i = res["business_id"].map(idx).values
r = res["stars"].values.astype(float)
n_u, n_i = len(uid), len(idx)

# sesgos regularizados
mu = r.mean(); bu = np.zeros(n_u); bi = np.zeros(n_i)
cnt_i = np.bincount(i, minlength=n_i); cnt_u = np.bincount(u, minlength=n_u)
for _ in range(15):
    bi = np.bincount(i, weights=r - mu - bu[u], minlength=n_i) / (REG_I + cnt_i)
    bu = np.bincount(u, weights=r - mu - bi[i], minlength=n_u) / (REG_U + cnt_u)

# coseno ajustado sobre usuarios comunes + shrinkage
media_u = np.bincount(u, weights=r, minlength=n_u) / np.maximum(cnt_u, 1)
a = (r - media_u[u]).astype(np.float32)
A = sp.csr_matrix((a, (u, i)), shape=(n_u, n_i))
B = sp.csr_matrix((np.ones_like(a), (u, i)), shape=(n_u, n_i))
num = (A.T @ A).toarray(); Q = A.multiply(A).tocsr(); parcial = (Q.T @ B).toarray()
den = np.sqrt(parcial * parcial.T)
sim = np.divide(num, den, out=np.zeros_like(num), where=den > 0)
nco = (B.T @ B).toarray()
sim = sim * (nco / (nco + LAM)); np.fill_diagonal(sim, 0)

vecinos = []
for k in range(n_i):
    fila = sim[k]
    top = np.argpartition(-fila, K_VECINOS)[:K_VECINOS]
    top = top[np.argsort(-fila[top])]
    vecinos.append([[int(j), round(float(fila[j]), 4)] for j in top if fila[j] > 0.001])

def cats(c):
    lista = [x.strip() for x in str(c).split(",")] if isinstance(c, str) else []
    lista = [x for x in lista if x not in GENERICAS] or [x for x in lista if x not in {"Restaurants"}]
    return ", ".join(lista[:3])

def tipos_de(c):
    s = {x.strip() for x in str(c).split(",")} if isinstance(c, str) else set()
    return "".join(t[0] for t, ks in TIPOS.items() if s & ks)  # "R", "C", "B" combinados

locales = []
for k, row in neg.iterrows():
    t = tipos_de(row["categories"])
    principal = "R" if "R" in t else ("C" if "C" in t else "B")
    locales.append({"n": row["name"], "d": str(row["address"]) if isinstance(row["address"], str) else "",
                    "c": cats(row["categories"]), "t": principal, "f": t,
                    "la": round(float(row["latitude"]), 5), "lo": round(float(row["longitude"]), 5),
                    "r": int(cnt_i[k]), "s": float(row["stars"]), "b": round(float(bi[k]), 4)})

modelo = {"mu": round(float(mu), 4), "regU": REG_U, "beta": 1.0, "k": 80, "lam": LAM,
          "usuarios": n_u, "calificaciones": int(len(r)), "locales": locales, "vecinos": vecinos}
with open(SALIDA, "w", encoding="utf-8") as f:
    json.dump(modelo, f, ensure_ascii=False, separators=(",", ":"))
print(f"Exportado: {n_i} locales, {n_u} usuarios, {len(r)} calificaciones -> {SALIDA}")
