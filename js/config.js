/* =========================================================================
   CONFIGURACIÓN DE SUPABASE · EDITABLESGRAFICOS
   Reemplaza los dos valores de "supabase" por los de tu proyecto
   (Supabase → Project Settings → Data API / API Keys).
   El README explica el paso a paso.
   ========================================================================= */
window.EG_CONFIG = {
  supabase: {
    url: "https://ivpbyrftoxkowbvrvrbz.supabase.co",
    anonKey: "sb_publishable_lnEcQUmr6Ls_DugnxiotDA_XKEH7Eoa"
  },

  /* Permite ingresar con un nombre de usuario corto en lugar del email.
     Si alguien escribe "juan", la app usa "juan@editablesgraficos.app".
     Crea los usuarios en Supabase con ese formato de email.
     Los usuarios con email real también pueden ingresar escribiendo su email completo. */
  dominioUsuarios: "editablesgraficos.app"
};
