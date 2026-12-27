# TallerBase — Especificación de Seguridad (Firestore)

## 1. Invariantes de Datos

1. **Aislamiento por propietario**: Cada documento en `materials`, `recipes`, `movements`, `batches` y `settings` pertenece estrictamente a un `ownerId` igual a `request.auth.uid`. Ningún usuario autenticado puede leer, listar, modificar ni eliminar registros de otro usuario.
2. **Integridad temporal**: `createdAt` y `updatedAt` se exigen iguales a `request.time` (nunca marcas de tiempo arbitrarias del cliente). En `update`, `createdAt` y `ownerId` son inmutables.
3. **Registros contables inmutables**: `movements` y `batches` son libros de auditoría de solo anexado (`create` permitido; `update` y `delete` prohibidos).
4. **Cero campos sombra**: Tanto `create` (`hasAll` + `hasOnly`) como `update` (`affectedKeys().hasOnly`) bloquean cualquier campo no declarado en el esquema.
5. **Integridad referencial**: Todo `movement` debe referenciar un `materialId` existente tras el lote (`existsAfter` + `getAfter().data.ownerId == request.auth.uid`). Todo `batch` debe referenciar un `recipeId` existente perteneciente al mismo propietario.
6. **Sin PII en Firestore**: Los documentos no almacenan correos, teléfonos ni direcciones personales.

## 2. Payloads de Prueba Adversarial ("Dirty Dozen")

1. **Identity Spoofing en Material**: `{ ownerId: "other-uid", name: "Resina", ... }` → `PERMISSION_DENIED`.
2. **Shadow Field en Create**: `{ ...validMaterial, isAdmin: true }` → `PERMISSION_DENIED`.
3. **Shadow Field en Update**: `{ ...validMaterial, extraField: "hack" }` → `PERMISSION_DENIED`.
4. **Email No Verificado**: Write con `email_verified: false` → `PERMISSION_DENIED`.
5. **ID Poisoning**: Document path `/materials/${'a'.repeat(300)}` o con espacios → `PERMISSION_DENIED`.
6. **Stock Negativo**: `{ ...validMaterial, stock: -5 }` → `PERMISSION_DENIED`.
7. **Timestamp Falsificado**: `{ ...validMaterial, createdAt: Timestamp(2020-01-01) }` → `PERMISSION_DENIED`.
8. **Lista de Ingredientes Excedida**: `recipe.ingredients` con 41 elementos → `PERMISSION_DENIED`.
9. **Lista de Ingredientes Vacía**: `recipe.ingredients` con 0 elementos → `PERMISSION_DENIED`.
10. **Mutación de Movimiento**: `update` o `delete` sobre `/movements/{id}` → `PERMISSION_DENIED`.
11. **Consulta List No Acotada**: `getDocs(collection(db, 'materials'))` sin `where('ownerId', '==', uid)` → `PERMISSION_DENIED`.
12. **Settings de Otro Usuario**: Write a `/settings/other-uid` → `PERMISSION_DENIED`.
