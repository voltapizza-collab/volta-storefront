# Global Manager local con datos de producción

Por defecto el panel usa la API configurada para el storefront. El error `503 admin_access_not_configured` indica que el backend seleccionado no tiene configurado el acceso global. Se produce antes de validar la contraseña.

Para trabajar desde este equipo con la API desplegada, añadir `REACT_APP_LOCAL_MANAGER_PRODUCTION=true` al archivo local `.env.local` del storefront y volver a compilar o reiniciar el servidor de desarrollo. Este archivo queda fuera de Git. No guardar contraseñas ni hashes en variables de React.

Abrir [Global Manager](http://localhost:3000/global-manager) y comprobar el aviso **Producción** antes de iniciar sesión. Este modo solo se activa en ese origen y para la sección de administración global. El acceso, las consultas, las escrituras y el cierre de sesión usan la API oficial. Los cambios afectan a datos reales. Las funciones del código local que aún no se han publicado pueden estar indisponibles.

El resto del storefront, POS y backoffice conservan su conexión habitual. Para volver al modo anterior, cerrar sesión, quitar la variable y recompilar. Si se usa `npm run serve`, recompilar con `npm run build` antes de recargar. Las sesiones de ambos modos se guardan por separado.
