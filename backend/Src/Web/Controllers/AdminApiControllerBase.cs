using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;

namespace Web.Controllers;

public abstract class AdminApiControllerBase : ControllerBase
{
    protected string CurrentUserId =>
        User.FindFirst(ClaimTypes.NameIdentifier)?.Value ?? User.FindFirst("nameid")?.Value ?? string.Empty;
}
